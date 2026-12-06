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
        UNUserNotificationCenter.current().delegate = self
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
        guard let info = response.notification.request.content.userInfo["linkoo"] as? [String: Any] else { return }
        var payload: [String: String] = [:]
        if let threadId = info["threadId"] as? String { payload["threadId"] = threadId }
        if let messageId = info["messageId"] as? String { payload["messageId"] = messageId }
        guard !payload.isEmpty else { return }
        await MainActor.run { PushRelay.shared.open(payload) }
    }
}
