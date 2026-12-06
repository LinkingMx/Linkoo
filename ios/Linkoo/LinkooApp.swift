import SwiftUI
import UserNotifications

@main
struct LinkooApp: App {
    @UIApplicationDelegateAdaptor(PushAppDelegate.self) private var appDelegate
    @Environment(\.scenePhase) private var scenePhase

    init() {
        AudioSetup.configure()
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .onOpenURL { WebController.open($0) }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                UNUserNotificationCenter.current().setBadgeCount(0)
            }
        }
    }
}
