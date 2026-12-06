import Foundation
import Security

struct SharedCredential: Codable, Equatable {
    let name: String
    let value: String
    let host: String
}

enum SharedStore {
    private static let fallbackGroup = "group.mx.linking.linkoo"
    private static let serverKey = "linkoo.serverURL"
    private static let service = "linkoo.access"
    private static let account = "default"

    static let appGroup: String = {
        let raw = Bundle.main.object(forInfoDictionaryKey: "LinkooAppGroup") as? String ?? ""
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty || trimmed.contains("$(") ? fallbackGroup : trimmed
    }()

    static var defaults: UserDefaults {
        UserDefaults(suiteName: appGroup) ?? .standard
    }

    static func serverURL() -> URL? {
        guard let raw = defaults.string(forKey: serverKey) else { return nil }
        return URL(string: raw)
    }

    static func setServerURL(_ url: URL?) {
        if let url {
            defaults.set(url.absoluteString, forKey: serverKey)
        } else {
            defaults.removeObject(forKey: serverKey)
        }
    }

    private static var keychainGroup: String? {
        let raw = (Bundle.main.object(forInfoDictionaryKey: "LinkooKeychainGroup") as? String ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return raw.isEmpty || raw.contains("$(") ? nil : raw
    }

    private static func baseQuery() -> [String: Any] {
        var query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        if let group = keychainGroup {
            query[kSecAttrAccessGroup as String] = group
        }
        return query
    }

    static func credential() -> SharedCredential? {
        var query = baseQuery()
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return try? JSONDecoder().decode(SharedCredential.self, from: data)
    }

    static func setCredential(_ credential: SharedCredential) {
        guard let data = try? JSONEncoder().encode(credential) else { return }
        let update: [String: Any] = [kSecValueData as String: data]
        let status = SecItemUpdate(baseQuery() as CFDictionary, update as CFDictionary)
        if status == errSecItemNotFound {
            var add = baseQuery()
            add[kSecValueData as String] = data
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            SecItemAdd(add as CFDictionary, nil)
        }
    }

    static func clearCredential() {
        SecItemDelete(baseQuery() as CFDictionary)
    }
}
