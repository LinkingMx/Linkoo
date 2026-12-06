import AVFAudio
import CallKit
import UIKit
@preconcurrency import WebRTC

private enum CallError: Error {
    case unauthorized
    case consent
    case noModel
    case network
    case server

    var message: String {
        switch self {
        case .unauthorized: return "Abre Linkoo de nuevo para iniciar sesión"
        case .consent: return "Acepta el uso de datos en Linkoo"
        case .noModel: return "Configura un modelo en Linkoo"
        case .network, .server: return "No se pudo conectar la llamada"
        }
    }
}

@MainActor
final class NativeCall: NSObject {
    static let shared = NativeCall()

    weak var controller: WebController?

    private let provider: CXProvider
    private let callController = CXCallController()
    private let http: URLSession
    private var factory: RTCPeerConnectionFactory?
    private var peer: RTCPeerConnection?
    private var audioTrack: RTCAudioTrack?
    private var dataChannel: RTCDataChannel?
    private var callId: UUID?
    private var voice: String?
    private var sessionId: String?
    private var startedAt: Double?
    private var connected = false
    private var muted = false
    private var graceTask: Task<Void, Never>?
    private var gatherWaiter: CheckedContinuation<Void, Never>?
    private var pendingTerminal: [String: Any]?
    private var terminalInFlight = false

    private override init() {
        let configuration = CXProviderConfiguration()
        configuration.supportsVideo = false
        configuration.maximumCallsPerCallGroup = 1
        configuration.maximumCallGroups = 1
        configuration.supportedHandleTypes = [.generic]
        configuration.includesCallsInRecents = false
        configuration.iconTemplateImageData = Self.iconData()
        provider = CXProvider(configuration: configuration)
        let sessionConfig = URLSessionConfiguration.ephemeral
        sessionConfig.httpShouldSetCookies = false
        sessionConfig.httpCookieAcceptPolicy = .never
        sessionConfig.timeoutIntervalForRequest = 30
        sessionConfig.waitsForConnectivity = false
        http = URLSession(configuration: sessionConfig)
        super.init()
        provider.setDelegate(self, queue: .main)
        NotificationCenter.default.addObserver(
            forName: UIApplication.willEnterForegroundNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated { self?.redeliver() }
        }
    }

    private static func iconData() -> Data? {
        guard let image = UIImage(named: "BrandMark") else { return nil }
        let size = CGSize(width: 80, height: 80)
        let renderer = UIGraphicsImageRenderer(size: size)
        return renderer.image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }.pngData()
    }

    func handle(_ body: [String: Any]) {
        switch body["action"] as? String {
        case "start": start(voice: body["voice"] as? String)
        case "stop": requestEnd()
        case "mute": requestMute(body["muted"] as? Bool ?? false)
        default: break
        }
    }

    func redeliver() {
        if let terminal = pendingTerminal, !terminalInFlight {
            send(terminal, terminal: true)
        }
        guard callId != nil else { return }
        send(["phase": "connecting"])
        guard let sessionId else { return }
        if connected {
            send(["phase": "connected", "sessionId": sessionId, "startedAt": startedAt ?? Date().timeIntervalSince1970 * 1000])
        } else {
            send(["phase": "session", "sessionId": sessionId])
        }
        if muted { send(["phase": "muted", "muted": true]) }
    }

    private func send(_ payload: [String: Any], terminal: Bool = false) {
        guard let controller else { return }
        if terminal {
            pendingTerminal = payload
            terminalInFlight = true
            controller.deliver("linkooCall", payload) { [weak self] delivered in
                MainActor.assumeIsolated {
                    guard let self else { return }
                    self.terminalInFlight = false
                    if delivered { self.pendingTerminal = nil }
                }
            }
        } else {
            controller.deliver("linkooCall", payload)
        }
    }

    private func start(voice: String?) {
        guard callId == nil else { return }
        pendingTerminal = nil
        let id = UUID()
        callId = id
        self.voice = voice
        sessionId = nil
        startedAt = nil
        connected = false
        muted = false
        send(["phase": "connecting"])
        Task { @MainActor in
            let granted = await AVAudioApplication.requestRecordPermission()
            guard self.callId == id else { return }
            guard granted else {
                self.callId = nil
                self.send(["phase": "failed", "message": "Permite el acceso al micrófono para Linkoo"], terminal: true)
                return
            }
            let handle = CXHandle(type: .generic, value: "Linkoo")
            let action = CXStartCallAction(call: id, handle: handle)
            action.isVideo = false
            self.callController.request(CXTransaction(action: action)) { error in
                guard error != nil else { return }
                Task { @MainActor in
                    guard self.callId == id else { return }
                    self.teardown()
                    self.send(["phase": "failed", "message": CallError.network.message], terminal: true)
                }
            }
        }
    }

    private func requestEnd() {
        guard let id = callId else { return }
        callController.request(CXTransaction(action: CXEndCallAction(call: id))) { error in
            guard error != nil else { return }
            Task { @MainActor in
                guard self.callId == id else { return }
                self.teardown()
                self.send(["phase": "ended"], terminal: true)
            }
        }
    }

    private func requestMute(_ value: Bool) {
        guard let id = callId else { return }
        callController.request(CXTransaction(action: CXSetMutedCallAction(call: id, muted: value))) { error in
            guard error != nil else { return }
            Task { @MainActor in
                guard self.callId == id else { return }
                self.applyMute(value)
            }
        }
    }

    private func applyMute(_ value: Bool) {
        muted = value
        audioTrack?.isEnabled = !value
        send(["phase": "muted", "muted": value])
    }

    private func connect(id: UUID) async {
        do {
            let audio = RTCAudioSession.sharedInstance()
            audio.useManualAudio = true
            audio.isAudioEnabled = false
            let config = RTCAudioSessionConfiguration.webRTC()
            config.category = AVAudioSession.Category.playAndRecord.rawValue
            config.mode = AVAudioSession.Mode.voiceChat.rawValue
            config.categoryOptions = [.defaultToSpeaker, .allowBluetoothHFP]
            RTCAudioSessionConfiguration.setWebRTC(config)

            let factory = RTCPeerConnectionFactory()
            self.factory = factory
            let rtcConfig = RTCConfiguration()
            rtcConfig.sdpSemantics = .unifiedPlan
            let constraints = RTCMediaConstraints(mandatoryConstraints: nil, optionalConstraints: nil)
            guard let peer = factory.peerConnection(with: rtcConfig, constraints: constraints, delegate: self) else {
                throw CallError.network
            }
            self.peer = peer
            let audioConstraints = RTCMediaConstraints(
                mandatoryConstraints: nil,
                optionalConstraints: [
                    "googEchoCancellation": "true",
                    "googAutoGainControl": "true",
                    "googNoiseSuppression": "true",
                    "googHighpassFilter": "true"
                ]
            )
            let source = factory.audioSource(with: audioConstraints)
            let track = factory.audioTrack(with: source, trackId: "linkoo-audio")
            track.isEnabled = !muted
            audioTrack = track
            peer.add(track, streamIds: ["linkoo-stream"])
            dataChannel = peer.dataChannel(forLabel: "oai-events", configuration: RTCDataChannelConfiguration())

            let offerConstraints = RTCMediaConstraints(
                mandatoryConstraints: ["OfferToReceiveAudio": "true", "OfferToReceiveVideo": "false"],
                optionalConstraints: nil
            )
            let offer = try await createOffer(peer, offerConstraints)
            guard callId == id else { return }
            try await setLocal(peer, offer)
            await waitForGathering(peer)
            guard callId == id, let sdp = peer.localDescription?.sdp else { return }

            var body: [String: Any] = ["sdp": sdp]
            if let voice, !voice.isEmpty { body["voice"] = voice }
            let data = try await post("/api/voice/live/start", body: body)
            guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let session = json["sessionId"] as? String,
                  let answer = json["sdp"] as? String else { throw CallError.server }
            guard callId == id else {
                stop(session: session)
                return
            }
            sessionId = session
            send(["phase": "session", "sessionId": session])
            try await setRemote(peer, RTCSessionDescription(type: .answer, sdp: answer))
        } catch {
            guard callId == id else { return }
            fail((error as? CallError)?.message ?? CallError.network.message)
        }
    }

    private func createOffer(_ peer: RTCPeerConnection, _ constraints: RTCMediaConstraints) async throws -> RTCSessionDescription {
        try await withCheckedThrowingContinuation { continuation in
            peer.offer(for: constraints) { description, error in
                if let description {
                    continuation.resume(returning: description)
                } else {
                    continuation.resume(throwing: error ?? CallError.network)
                }
            }
        }
    }

    private func setLocal(_ peer: RTCPeerConnection, _ description: RTCSessionDescription) async throws {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            peer.setLocalDescription(description) { error in
                if let error { continuation.resume(throwing: error) } else { continuation.resume() }
            }
        }
    }

    private func setRemote(_ peer: RTCPeerConnection, _ description: RTCSessionDescription) async throws {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            peer.setRemoteDescription(description) { error in
                if let error { continuation.resume(throwing: error) } else { continuation.resume() }
            }
        }
    }

    private func waitForGathering(_ peer: RTCPeerConnection) async {
        if peer.iceGatheringState == .complete { return }
        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            gatherWaiter = continuation
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 5_000_000_000)
                self.resumeGather()
            }
        }
    }

    private func resumeGather() {
        let waiter = gatherWaiter
        gatherWaiter = nil
        waiter?.resume()
    }

    private func request(_ path: String) throws -> URLRequest {
        guard let server = SharedStore.serverURL() ?? AppConfig.serverURL,
              let credential = SharedStore.credential() else { throw CallError.unauthorized }
        var request = URLRequest(url: server.appendingPathComponent(path))
        request.httpMethod = "POST"
        request.httpShouldHandleCookies = false
        request.setValue("\(credential.name)=\(credential.value)", forHTTPHeaderField: "Cookie")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        return request
    }

    private func post(_ path: String, body: [String: Any]) async throws -> Data {
        var request = try request(path)
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await http.data(for: request)
        } catch {
            throw CallError.network
        }
        guard let status = (response as? HTTPURLResponse)?.statusCode else { throw CallError.server }
        switch status {
        case 200..<300: return data
        case 401: throw CallError.unauthorized
        case 409:
            if String(decoding: data, as: UTF8.self).contains("ai_consent_required") { throw CallError.consent }
            throw CallError.server
        case 503: throw CallError.noModel
        default: throw CallError.server
        }
    }

    private func stop(session: String) {
        guard var request = try? request("/api/voice/live/stop") else { return }
        request.httpBody = try? JSONSerialization.data(withJSONObject: ["sessionId": session])
        let client = http
        var task = UIBackgroundTaskIdentifier.invalid
        task = UIApplication.shared.beginBackgroundTask(withName: "linkoo.call.stop") {
            UIApplication.shared.endBackgroundTask(task)
        }
        let work = request
        Task.detached {
            _ = try? await client.data(for: work)
            await MainActor.run { UIApplication.shared.endBackgroundTask(task) }
        }
    }

    private func teardown() {
        graceTask?.cancel()
        graceTask = nil
        resumeGather()
        let session = sessionId
        dataChannel?.close()
        peer?.close()
        dataChannel = nil
        audioTrack = nil
        peer = nil
        factory = nil
        callId = nil
        sessionId = nil
        connected = false
        muted = false
        if let session { stop(session: session) }
    }

    private func fail(_ message: String) {
        guard let id = callId else { return }
        provider.reportCall(with: id, endedAt: Date(), reason: .failed)
        teardown()
        send(["phase": "failed", "message": message], terminal: true)
    }

    private func handleConnection(_ state: RTCPeerConnectionState) {
        guard let id = callId else { return }
        graceTask?.cancel()
        graceTask = nil
        switch state {
        case .connected:
            guard !connected else { return }
            connected = true
            let now = Date()
            startedAt = now.timeIntervalSince1970 * 1000
            provider.reportOutgoingCall(with: id, connectedAt: now)
            if let sessionId {
                send(["phase": "connected", "sessionId": sessionId, "startedAt": startedAt ?? 0])
            }
        case .failed:
            fail("Se perdió la conexión de la llamada")
        case .disconnected:
            graceTask = Task { @MainActor in
                try? await Task.sleep(nanoseconds: 8_000_000_000)
                guard !Task.isCancelled, self.callId == id else { return }
                self.fail("Se perdió la conexión de la llamada")
            }
        case .closed:
            provider.reportCall(with: id, endedAt: Date(), reason: .remoteEnded)
            teardown()
            send(["phase": "ended"], terminal: true)
        default:
            break
        }
    }
}

extension NativeCall: CXProviderDelegate {
    nonisolated func providerDidReset(_ provider: CXProvider) {
        MainActor.assumeIsolated {
            guard callId != nil else { return }
            teardown()
            send(["phase": "ended"], terminal: true)
        }
    }

    nonisolated func provider(_ provider: CXProvider, perform action: CXStartCallAction) {
        MainActor.assumeIsolated {
            guard callId == action.callUUID else {
                action.fail()
                return
            }
            provider.reportOutgoingCall(with: action.callUUID, startedConnectingAt: Date())
            action.fulfill()
            let id = action.callUUID
            Task { @MainActor in await self.connect(id: id) }
        }
    }

    nonisolated func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
        MainActor.assumeIsolated {
            if callId == action.callUUID {
                teardown()
                send(["phase": "ended"], terminal: true)
            }
            action.fulfill()
        }
    }

    nonisolated func provider(_ provider: CXProvider, perform action: CXSetMutedCallAction) {
        MainActor.assumeIsolated {
            if callId == action.callUUID { applyMute(action.isMuted) }
            action.fulfill()
        }
    }

    nonisolated func provider(_ provider: CXProvider, didActivate audioSession: AVAudioSession) {
        let session = RTCAudioSession.sharedInstance()
        session.audioSessionDidActivate(audioSession)
        session.isAudioEnabled = true
    }

    nonisolated func provider(_ provider: CXProvider, didDeactivate audioSession: AVAudioSession) {
        let session = RTCAudioSession.sharedInstance()
        session.audioSessionDidDeactivate(audioSession)
        session.isAudioEnabled = false
    }
}

extension NativeCall: RTCPeerConnectionDelegate {
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange stateChanged: RTCSignalingState) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didAdd stream: RTCMediaStream) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didRemove stream: RTCMediaStream) {}
    nonisolated func peerConnectionShouldNegotiate(_ peerConnection: RTCPeerConnection) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCIceConnectionState) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didGenerate candidate: RTCIceCandidate) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didRemove candidates: [RTCIceCandidate]) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didOpen dataChannel: RTCDataChannel) {}

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCIceGatheringState) {
        guard newState == .complete else { return }
        Task { @MainActor in self.resumeGather() }
    }

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCPeerConnectionState) {
        Task { @MainActor in
            guard self.peer === peerConnection else { return }
            self.handleConnection(newState)
        }
    }
}
