import Foundation

final class ServerStore: ObservableObject {
    static let shared = ServerStore()
    private static let key = "linkoo.serverURL"

    @Published private(set) var url: URL?

    private init() {
        Self.migrateLegacy()
        url = Self.stored
    }

    private static func migrateLegacy() {
        let legacy = UserDefaults.standard
        guard let raw = legacy.string(forKey: key) else { return }
        if SharedStore.serverURL() == nil, let url = URL(string: raw) {
            SharedStore.setServerURL(url)
        }
        legacy.removeObject(forKey: key)
    }

    static var stored: URL? {
        SharedStore.serverURL()
    }

    static var prefill: String {
        var raw = Bundle.main.object(forInfoDictionaryKey: "LinkooServerURL") as? String ?? ""
        #if DEBUG
        if let override = ProcessInfo.processInfo.environment["LINKOO_SERVER_URL"], !override.isEmpty {
            raw = override
        }
        #endif
        raw = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        return raw.isEmpty || raw.contains("example.invalid") ? "" : raw
    }

    func save(_ url: URL) {
        SharedStore.setServerURL(url)
        self.url = url
    }

    func clear() {
        SharedStore.setServerURL(nil)
        url = nil
    }
}
