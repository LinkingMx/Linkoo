import UIKit
import UserNotifications

enum PushEnvironment {
    static var current: String {
        #if DEBUG
        return "sandbox"
        #else
        return "production"
        #endif
    }
}

final class PushRelay {
    static let shared = PushRelay()

    weak var controller: WebController? {
        didSet { flush() }
    }
    private var pendingOpen: [String: String]?

    func open(_ payload: [String: String]) {
        pendingOpen = payload
        flush()
    }

    private func flush() {
        guard let controller, let payload = pendingOpen else { return }
        pendingOpen = nil
        controller.deliver("linkooOpenNotification", payload)
    }

    func tokenReceived(_ token: String) {
        report(permission: "granted", token: token)
    }

    func registrationFailed() {
        report(permission: "granted", token: nil)
    }

    func report(permission: String, token: String?) {
        var payload: [String: String] = ["permission": permission, "environment": PushEnvironment.current]
        if let token { payload["token"] = token }
        controller?.deliver("linkooPush", payload)
    }

    func enable() {
        Task { @MainActor in
            let center = UNUserNotificationCenter.current()
            let granted = (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
            if granted {
                UIApplication.shared.registerForRemoteNotifications()
            } else {
                self.report(permission: await Self.permission(), token: nil)
            }
        }
    }

    func status() {
        Task { @MainActor in
            let permission = await Self.permission()
            if permission == "granted" {
                UIApplication.shared.registerForRemoteNotifications()
            } else {
                self.report(permission: permission, token: nil)
            }
        }
    }

    private static func permission() async -> String {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral: return "granted"
        case .denied: return "denied"
        default: return "notDetermined"
        }
    }
}

final class PushAppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        center.setNotificationCategories([ReplyAction.category])
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        PushRelay.shared.tokenReceived(deviceToken.map { String(format: "%02x", $0) }.joined())
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        PushRelay.shared.registrationFailed()
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        []
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse
    ) async {
        let info = response.notification.request.content.userInfo["linkoo"] as? [String: Any]
        if response.actionIdentifier == ReplyAction.identifier {
            guard let text = (response as? UNTextInputNotificationResponse)?.userText
                .trimmingCharacters(in: .whitespacesAndNewlines), !text.isEmpty else { return }
            await ReplyAction.send(text: text, threadId: info?["threadId"] as? String)
            return
        }
        guard let info else { return }
        var payload: [String: String] = [:]
        if let threadId = info["threadId"] as? String { payload["threadId"] = threadId }
        if let messageId = info["messageId"] as? String { payload["messageId"] = messageId }
        guard !payload.isEmpty else { return }
        await MainActor.run { PushRelay.shared.open(payload) }
    }
}

enum ReplyAction {
    static let identifier = "reply"
    static let categoryIdentifier = "LINKOO_REPLY"

    static var category: UNNotificationCategory {
        let action = UNTextInputNotificationAction(
            identifier: identifier,
            title: "Responder",
            options: [.authenticationRequired],
            textInputButtonTitle: "Enviar",
            textInputPlaceholder: "Escribe a Linkoo…"
        )
        return UNNotificationCategory(
            identifier: categoryIdentifier,
            actions: [action],
            intentIdentifiers: [],
            options: []
        )
    }

    static func send(text: String, threadId: String?) async {
        let task = await MainActor.run {
            UIApplication.shared.beginBackgroundTask(withName: "linkoo-reply")
        }
        let ok = await post(text: text, threadId: threadId)
        if !ok { await notifyFailure(threadId: threadId) }
        if task != .invalid {
            await MainActor.run { UIApplication.shared.endBackgroundTask(task) }
        }
    }

    private static func post(text: String, threadId: String?) async -> Bool {
        guard let server = SharedStore.serverURL(), let credential = SharedStore.credential() else { return false }
        var body: [String: String] = ["text": text, "clientMessageId": UUID().uuidString.lowercased()]
        if let threadId { body["threadId"] = threadId }
        guard let data = try? JSONSerialization.data(withJSONObject: body) else { return false }
        var request = URLRequest(url: server.appendingPathComponent("api/messages"))
        request.httpMethod = "POST"
        request.httpShouldHandleCookies = false
        request.timeoutInterval = 25
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("\(credential.name)=\(credential.value)", forHTTPHeaderField: "Cookie")
        request.httpBody = data
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieAcceptPolicy = .never
        config.timeoutIntervalForRequest = 25
        config.timeoutIntervalForResource = 25
        config.waitsForConnectivity = false
        guard let (_, response) = try? await URLSession(configuration: config).data(for: request),
              let http = response as? HTTPURLResponse else { return false }
        return (200..<300).contains(http.statusCode)
    }

    private static func notifyFailure(threadId: String?) async {
        let content = UNMutableNotificationContent()
        content.title = "Linkoo"
        content.body = "No se pudo enviar tu respuesta. Abre Linkoo para reintentar."
        content.sound = .default
        var linkoo: [String: Any] = [:]
        if let threadId {
            content.threadIdentifier = threadId
            linkoo["threadId"] = threadId
        }
        content.userInfo = ["linkoo": linkoo]
        let request = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
        try? await UNUserNotificationCenter.current().add(request)
    }
}
