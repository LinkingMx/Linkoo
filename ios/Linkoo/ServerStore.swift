import Foundation

final class ServerStore: ObservableObject {
    static let shared = ServerStore()
    private static let key = "linkoo.serverURL"

    @Published private(set) var url: URL?

    private init() {
        url = Self.stored
    }

    static var stored: URL? {
        guard let raw = UserDefaults.standard.string(forKey: key) else { return nil }
        return URL(string: raw)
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
        UserDefaults.standard.set(url.absoluteString, forKey: Self.key)
        self.url = url
    }

    func clear() {
        UserDefaults.standard.removeObject(forKey: Self.key)
        url = nil
    }
}
