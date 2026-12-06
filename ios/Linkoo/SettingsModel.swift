import SwiftUI
import UIKit

enum LoadPhase: Equatable {
    case loading
    case ready
    case failed(String)
}

enum Connection {
    case checking
    case online
    case offline
}

@MainActor
final class SettingsModel: ObservableObject {
    private weak var controller: WebController?
    private var api: SettingsAPI?

    let host: String

    @Published var connection = Connection.checking
    @Published var phase = LoadPhase.loading
    @Published var permission = "notDetermined"
    @Published var pushAvailable = true
    @Published var deviceId: String?
    @Published var pushBusy = false
    @Published var preview = false
    @Published var testing = false
    @Published var testMessage: String?
    @Published var quietLoaded = false
    @Published var quietEnabled = false
    @Published var quietStart = SettingsModel.date(from: "22:00")
    @Published var quietEnd = SettingsModel.date(from: "08:00")
    @Published var aiConsent: Bool?
    @Published var usageData: Bool?
    @Published var saving = false
    @Published var errorMessage: String?

    init(controller: WebController) {
        self.controller = controller
        api = SettingsAPI()
        let url = SharedStore.serverURL()
        host = [url?.host, url?.port.map(String.init)].compactMap { $0 }.joined(separator: ":")
    }

    var pushOn: Bool { permission == "granted" && deviceId != nil }
    var denied: Bool { permission == "denied" }

    static func date(from text: String) -> Date {
        let parts = text.split(separator: ":").compactMap { Int($0) }
        var components = Calendar.current.dateComponents([.year, .month, .day], from: Date())
        components.hour = parts.first ?? 0
        components.minute = parts.count > 1 ? parts[1] : 0
        return Calendar.current.date(from: components) ?? Date()
    }

    static func text(from date: Date) -> String {
        let parts = Calendar.current.dateComponents([.hour, .minute], from: date)
        return String(format: "%02d:%02d", parts.hour ?? 0, parts.minute ?? 0)
    }

    func load() async {
        api = SettingsAPI()
        guard let api else {
            phase = .failed(SettingsError.signedOut.localizedDescription)
            return
        }
        phase = .loading
        connection = .checking
        permission = await PushRelay.permission()
        deviceId = await controller?.pushDeviceId()
        async let online = api.reachable()
        var failure: String?
        do {
            let status: PushStatusInfo = try await api.get("api/push/status")
            pushAvailable = status.available
            preview = status.devices.first { $0.id == deviceId }?.preview ?? false
        } catch {
            failure = error.localizedDescription
        }
        do {
            let info: SessionInfo = try await api.get("api/session")
            aiConsent = info.settings?.aiConsent
            usageData = info.settings?.usageData
        } catch {
            failure = failure ?? error.localizedDescription
        }
        do {
            let prefs: QuietPreferences = try await api.get("api/preferences")
            quietEnabled = prefs.quietHoursEnabled
            quietStart = Self.date(from: prefs.quietStart)
            quietEnd = Self.date(from: prefs.quietEnd)
            quietLoaded = true
        } catch {
            failure = failure ?? error.localizedDescription
        }
        connection = await online ? .online : .offline
        phase = failure.map { .failed($0) } ?? .ready
    }

    func refreshPermission() async {
        permission = await PushRelay.permission()
        deviceId = await controller?.pushDeviceId()
    }

    func openSystemSettings() {
        guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
        UIApplication.shared.open(url)
    }

    func setPush(_ enabled: Bool) async {
        guard !pushBusy, let controller else { return }
        pushBusy = true
        defer { pushBusy = false }
        testMessage = nil
        do {
            try await controller.setPush(enabled)
        } catch {
            errorMessage = enabled
                ? "No se pudo activar las notificaciones. Abre Linkoo e inténtalo de nuevo."
                : "No se pudo desactivar las notificaciones. Inténtalo de nuevo."
            await refreshPermission()
            return
        }
        if !enabled {
            deviceId = nil
            preview = false
            return
        }
        for _ in 0..<24 {
            await refreshPermission()
            if denied || deviceId != nil { break }
            try? await Task.sleep(nanoseconds: 500_000_000)
        }
        if pushOn, let api, let status: PushStatusInfo = try? await api.get("api/push/status") {
            preview = status.devices.first { $0.id == deviceId }?.preview ?? false
        } else if !denied && !pushOn {
            errorMessage = "No se pudo registrar este iPhone. Inténtalo de nuevo."
        }
    }

    func setPreview(_ value: Bool) async {
        guard let api, let deviceId else { return }
        let old = preview
        preview = value
        do {
            try await api.patch("api/push/devices/\(deviceId)", ["preview": value])
        } catch {
            preview = old
            errorMessage = error.localizedDescription
        }
    }

    func sendTest() async {
        guard let api else { return }
        testing = true
        testMessage = nil
        defer { testing = false }
        do {
            let result: PushTestResult = try await api.post("api/push/test")
            if result.sent > 0 {
                testMessage = "Notificación de prueba enviada."
            } else {
                errorMessage = "No se pudo entregar la notificación de prueba."
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func setQuietEnabled(_ value: Bool) async {
        let old = quietEnabled
        quietEnabled = value
        if !(await patchPreferences(["quietHoursEnabled": value])) { quietEnabled = old }
    }

    func setQuietStart(_ value: Date) async {
        let old = quietStart
        quietStart = value
        if !(await patchPreferences(["quietStart": Self.text(from: value)])) { quietStart = old }
    }

    func setQuietEnd(_ value: Date) async {
        let old = quietEnd
        quietEnd = value
        if !(await patchPreferences(["quietEnd": Self.text(from: value)])) { quietEnd = old }
    }

    private func patchPreferences(_ body: [String: Any]) async -> Bool {
        guard let api else { return false }
        do {
            try await api.patch("api/preferences", body)
            return true
        } catch {
            errorMessage = error.localizedDescription
            return false
        }
    }

    func setAiConsent(_ value: Bool) async {
        guard let api else { return }
        let old = aiConsent
        aiConsent = value
        saving = true
        defer { saving = false }
        do {
            let info: SessionInfo = try await api.post("api/account/ai-consent", ["accepted": value])
            aiConsent = info.settings?.aiConsent ?? value
        } catch {
            aiConsent = old
            errorMessage = error.localizedDescription
        }
    }

    func setUsageData(_ value: Bool) async {
        guard let api else { return }
        let old = usageData
        usageData = value
        saving = true
        defer { saving = false }
        do {
            try await api.patch("api/account", ["usageData": value])
        } catch {
            usageData = old
            errorMessage = error.localizedDescription
        }
    }

    func deleteData() async -> Bool {
        guard let api else {
            errorMessage = SettingsError.signedOut.localizedDescription
            return false
        }
        saving = true
        defer { saving = false }
        do {
            let result: DeleteDataResult = try await api.post("api/account/delete-data", ["confirm": "ELIMINAR"])
            guard result.ok else {
                errorMessage = "No se pudo eliminar todo: \(result.kept.filter { $0.hasSuffix("(not removed)") }.joined(separator: ", "))."
                return false
            }
            controller?.afterDataDeleted()
            return true
        } catch {
            errorMessage = error.localizedDescription
            return false
        }
    }

    func changeServer() {
        controller?.resetServer()
    }
}
