import SwiftUI

@main
struct LinkooApp: App {
    init() {
        AudioSetup.configure()
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}
