import SwiftUI
import UIKit
import WebKit

final class WebController: NSObject, ObservableObject {
    @Published var isLoaded = false
    private var readyFallback: DispatchWorkItem?
    private var webReady = false
    private var pendingActions: [() -> Void] = []
    @Published var hasFailed = false
    @Published var showingSettings = false
    static var pendingURL: URL?

    let webView: WKWebView
    private var downloadDestination: URL?
    private var keyboardVisible = false
    private var offsetObservation: NSKeyValueObservation?

    override init() {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.applicationNameForUserAgent = AppConfig.userAgentToken
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        let scripts = WKUserContentController()
        configuration.userContentController = scripts
        scripts.addUserScript(WKUserScript(
            source: "window.linkooNativeCall = 1;",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        scripts.add(WeakScriptHandler(self), name: "linkoo")
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        webView.allowsLinkPreview = false
        webView.isOpaque = false
        webView.backgroundColor = Brand.background
        webView.scrollView.backgroundColor = Brand.background
        webView.scrollView.bounces = false
        webView.scrollView.alwaysBounceVertical = false
        webView.scrollView.alwaysBounceHorizontal = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.keyboardDismissMode = .onDrag
        if #available(iOS 16.4, *) {
            webView.isInspectable = true
        }
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(keyboardWillChange(_:)), name: UIResponder.keyboardWillShowNotification, object: nil)
        center.addObserver(self, selector: #selector(keyboardWillChange(_:)), name: UIResponder.keyboardWillHideNotification, object: nil)
        offsetObservation = webView.scrollView.observe(\.contentOffset, options: [.new]) { [weak self] scrollView, _ in
            guard let self, self.keyboardVisible, scrollView.contentOffset != .zero else { return }
            scrollView.contentOffset = .zero
        }
        PushRelay.shared.controller = self
        Task { @MainActor in NativeCall.shared.controller = self }
        load()
        if let url = Self.pendingURL {
            Self.pendingURL = nil
            handleDeepLink(url)
        }
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    @objc private func keyboardWillChange(_ note: Notification) {
        guard let info = note.userInfo,
              let end = info[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect,
              let duration = info[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double else { return }
        let hiding = note.name == UIResponder.keyboardWillHideNotification
        keyboardVisible = !hiding
        if !hiding { webView.scrollView.contentOffset = .zero }
        var overlap: CGFloat = 0
        if !hiding, let window = webView.window {
            let frame = webView.convert(webView.bounds, to: window)
            overlap = max(0, frame.maxY - end.minY)
        }
        let ms = Int((max(0, duration) * 1000).rounded())
        webView.evaluateJavaScript(
            "window.linkooKeyboard&&window.linkooKeyboard({height:\(Int(overlap.rounded())),duration:\(ms)})",
            completionHandler: nil
        )
    }

    func load() {
        webReady = false
        hasFailed = false
        isLoaded = false
        guard let url = AppConfig.serverURL else { return }
        webView.load(URLRequest(url: url))
    }

    func resetServer() {
        Task { @MainActor in
            await forgetPush()
            hasFailed = false
            isLoaded = false
            webView.load(URLRequest(url: URL(string: "about:blank")!))
            SharedStore.clearCredential()
            ServerStore.shared.clear()
        }
    }

    @MainActor
    private func forgetPush() async {
        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            var finished = false
            let finish = {
                if finished { return }
                finished = true
                continuation.resume()
            }
            Task { @MainActor in
                _ = try? await self.webView.callAsyncJavaScript(
                    "if (window.linkooPushForget) { await window.linkooPushForget(); } return null;",
                    arguments: [:],
                    in: nil,
                    contentWorld: .page
                )
                finish()
            }
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 2_000_000_000)
                finish()
            }
        }
    }

    func deliver(_ function: String, _ payload: [String: Any], attempt: Int = 0, completion: ((Bool) -> Void)? = nil) {
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8) else {
            completion?(false)
            return
        }
        let script = "(function(){if(typeof window.\(function)!=='function')return false;window.\(function)(\(json));return true;})()"
        webView.evaluateJavaScript(script) { [weak self] result, _ in
            guard result as? Bool != true else {
                completion?(true)
                return
            }
            guard attempt < 33 else {
                completion?(false)
                return
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                self?.deliver(function, payload, attempt: attempt + 1, completion: completion)
            }
        }
    }

    static func open(_ url: URL) {
        if let controller = PushRelay.shared.controller {
            controller.handleDeepLink(url)
        } else {
            pendingURL = url
        }
    }

    func handleDeepLink(_ url: URL) {
        guard url.scheme?.lowercased() == "linkoo", let action = url.host?.lowercased() else { return }
        switch action {
        case "ask", "voice", "call":
            whenReady { [weak self] in self?.deliver("linkooAction", ["action": action]) }
        case "settings":
            showingSettings = true
        case "camera":
            MediaPicker.shared.presentCamera { [weak self] files in self?.attach(files) }
        case "photos":
            MediaPicker.shared.presentPhotos { [weak self] files in self?.attach(files) }
        default:
            break
        }
    }

    private func attach(_ files: [PickedFile]) {
        let payload = files.map { ["name": $0.name, "type": $0.type, "data": $0.data] }
        whenReady { [weak self] in self?.deliver("linkooAttach", ["files": payload]) }
    }

    private func whenReady(_ action: @escaping () -> Void) {
        if webReady {
            action()
        } else {
            pendingActions.append(action)
        }
    }

    private func flushPending() {
        let actions = pendingActions
        pendingActions = []
        actions.forEach { $0() }
    }

    func syncCredential() {
        guard let host = AppConfig.serverURL?.host?.lowercased() else { return }
        webView.configuration.websiteDataStore.httpCookieStore.getAllCookies { [weak self] cookies in
            let match = cookies.first { cookie in
                guard cookie.name.hasPrefix("nod-access-") else { return false }
                let domain = cookie.domain.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "."))
                return domain == host || host.hasSuffix("." + domain)
            }
            DispatchQueue.main.async {
                if let match {
                    let credential = SharedCredential(name: match.name, value: match.value, host: host)
                    if SharedStore.credential() != credential {
                        SharedStore.setCredential(credential)
                    }
                } else if self?.isLoaded == true {
                    SharedStore.clearCredential()
                }
            }
        }
    }

    func pushDeviceId() async -> String? {
        let value = try? await webView.callAsyncJavaScript(
            "return window.linkooPushState ? window.linkooPushState().deviceId : null;",
            arguments: [:],
            in: nil,
            contentWorld: .page
        )
        return value as? String
    }

    func setPush(_ enabled: Bool) async throws {
        _ = try await webView.callAsyncJavaScript(
            "if (!window.linkooPushSet) throw new Error('web'); await window.linkooPushSet(enabled); return null;",
            arguments: ["enabled": enabled],
            in: nil,
            contentWorld: .page
        )
    }

    func settingsClosed() {
        webView.evaluateJavaScript("window.linkooRefresh && window.linkooRefresh()", completionHandler: nil)
    }

    func afterDataDeleted() {
        showingSettings = false
        SharedStore.clearCredential()
        let script = "try { Object.keys(localStorage).filter(function (k) { return k.indexOf('nod.') === 0; }).forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {} true;"
        webView.evaluateJavaScript(script) { [weak self] _, _ in
            DispatchQueue.main.async { self?.load() }
        }
    }

    func retry() {
        load()
    }

    private func openExternally(_ url: URL) {
        UIApplication.shared.open(url)
    }

    private func presentShareSheet(for fileURL: URL) {
        guard let root = UIApplication.shared.connectedScenes
            .compactMap({ $0 as? UIWindowScene })
            .flatMap(\.windows)
            .first(where: \.isKeyWindow)?.rootViewController else { return }
        var top = root
        while let presented = top.presentedViewController { top = presented }
        let sheet = UIActivityViewController(activityItems: [fileURL], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = top.view
        top.present(sheet, animated: true)
    }

    private func handleFailure(_ error: Error) {
        if (error as NSError).code == NSURLErrorCancelled { return }
        if !isLoaded { hasFailed = true }
    }
}

extension WebController: WKNavigationDelegate {
    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void
    ) {
        if navigationAction.shouldPerformDownload {
            decisionHandler(.download)
            return
        }
        guard let url = navigationAction.request.url else {
            decisionHandler(.cancel)
            return
        }
        let scheme = url.scheme?.lowercased() ?? ""
        let isMainFrame = navigationAction.targetFrame?.isMainFrame ?? true
        switch scheme {
        case "http", "https":
            if isMainFrame && !AppConfig.isSameOrigin(url) {
                openExternally(url)
                decisionHandler(.cancel)
            } else {
                decisionHandler(.allow)
            }
        case "about", "blob", "data":
            decisionHandler(.allow)
        default:
            if isMainFrame { openExternally(url) }
            decisionHandler(.cancel)
        }
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationResponse: WKNavigationResponse,
        decisionHandler: @escaping @MainActor @Sendable (WKNavigationResponsePolicy) -> Void
    ) {
        let disposition = (navigationResponse.response as? HTTPURLResponse)?
            .value(forHTTPHeaderField: "Content-Disposition")?.lowercased() ?? ""
        if disposition.hasPrefix("attachment") || !navigationResponse.canShowMIMEType {
            decisionHandler(.download)
        } else {
            decisionHandler(.allow)
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        hasFailed = false
        syncCredential()
        readyFallback?.cancel()
        let fallback = DispatchWorkItem { [weak self] in self?.reveal() }
        readyFallback = fallback
        DispatchQueue.main.asyncAfter(deadline: .now() + 6, execute: fallback)
    }

    private func reveal() {
        readyFallback?.cancel()
        readyFallback = nil
        guard !isLoaded else { return }
        withAnimation(.easeOut(duration: 0.25)) { isLoaded = true }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        handleFailure(error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        handleFailure(error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        load()
    }
}

extension WebController: WKUIDelegate {
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        guard let url = navigationAction.request.url else { return nil }
        let scheme = url.scheme?.lowercased() ?? ""
        if (scheme == "http" || scheme == "https") && AppConfig.isSameOrigin(url) {
            webView.load(navigationAction.request)
        } else if scheme != "about" {
            openExternally(url)
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping @MainActor @Sendable (WKPermissionDecision) -> Void
    ) {
        let allowed = type == .microphone
            && AppConfig.isSameOrigin(scheme: origin.protocol, host: origin.host, port: origin.port)
        decisionHandler(allowed ? .grant : .deny)
    }
}

extension WebController: WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let frame = message.frameInfo
        guard frame.isMainFrame,
              AppConfig.isSameOrigin(
                  scheme: frame.securityOrigin.protocol,
                  host: frame.securityOrigin.host,
                  port: frame.securityOrigin.port
              ),
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }
        switch type {
        case "ready":
            reveal()
            syncCredential()
            webReady = true
            flushPending()
            Task { @MainActor in NativeCall.shared.redeliver() }
        case "call":
            Task { @MainActor in NativeCall.shared.handle(body) }
        case "haptic":
            Haptics.play(body["style"] as? String, in: webView)
        case "settings":
            showingSettings = true
        case "server":
            if body["action"] as? String == "change" { resetServer() }
        case "push":
            switch body["action"] as? String {
            case "enable": PushRelay.shared.enable()
            case "status": PushRelay.shared.status()
            default: break
            }
        default:
            break
        }
    }
}

extension WebController: WKDownloadDelegate {
    func download(
        _ download: WKDownload,
        decideDestinationUsing response: URLResponse,
        suggestedFilename: String,
        completionHandler: @escaping @MainActor @Sendable (URL?) -> Void
    ) {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        } catch {
            completionHandler(nil)
            return
        }
        let name = suggestedFilename.isEmpty ? "archivo" : suggestedFilename
        let destination = directory.appendingPathComponent(name)
        downloadDestination = destination
        completionHandler(destination)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let destination = downloadDestination else { return }
        downloadDestination = nil
        presentShareSheet(for: destination)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        downloadDestination = nil
    }
}

enum Haptics {
    static func play(_ style: String?, in view: UIView) {
        switch style {
        case "light": impact(.light, in: view)
        case "medium": impact(.medium, in: view)
        case "heavy": impact(.heavy, in: view)
        case "soft": impact(.soft, in: view)
        case "rigid": impact(.rigid, in: view)
        case "selection":
            let generator = UISelectionFeedbackGenerator(view: view)
            generator.selectionChanged()
        case "success": notify(.success, in: view)
        case "warning": notify(.warning, in: view)
        case "error": notify(.error, in: view)
        default: break
        }
    }

    private static func impact(_ style: UIImpactFeedbackGenerator.FeedbackStyle, in view: UIView) {
        let generator = UIImpactFeedbackGenerator(style: style, view: view)
        generator.impactOccurred()
    }

    private static func notify(_ type: UINotificationFeedbackGenerator.FeedbackType, in view: UIView) {
        let generator = UINotificationFeedbackGenerator(view: view)
        generator.notificationOccurred(type)
    }
}

final class WeakScriptHandler: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) {
        self.target = target
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}
