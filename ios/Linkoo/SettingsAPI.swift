import Foundation

enum SettingsError: LocalizedError {
    case signedOut
    case offline
    case unauthorized
    case server(String)

    var errorDescription: String? {
        switch self {
        case .signedOut: return "Abre Linkoo e inicia sesión para cambiar estos ajustes."
        case .offline: return "No se pudo conectar con tu servidor. Revisa tu conexión o que Tailscale esté activo."
        case .unauthorized: return "Tu sesión caducó. Cierra Ajustes y vuelve a iniciar sesión en Linkoo."
        case .server(let message): return message
        }
    }
}

struct PushDeviceInfo: Decodable {
    let id: String
    let preview: Bool
}

struct PushStatusInfo: Decodable {
    let available: Bool
    let devices: [PushDeviceInfo]
}

struct QuietPreferences: Decodable {
    let quietHoursEnabled: Bool
    let quietStart: String
    let quietEnd: String
}

struct SessionInfo: Decodable {
    struct Settings: Decodable {
        let aiConsent: Bool
        let usageData: Bool
    }

    let settings: Settings?
}

struct PushTestResult: Decodable {
    let sent: Int
}

struct DeleteDataResult: Decodable {
    let ok: Bool
    let kept: [String]
}

struct SettingsAPI {
    let server: URL
    private let credential: SharedCredential?
    private let session: URLSession

    init?() {
        guard let server = SharedStore.serverURL() else { return nil }
        self.server = server
        credential = SharedStore.credential()
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieAcceptPolicy = .never
        config.timeoutIntervalForRequest = 20
        config.timeoutIntervalForResource = 30
        config.waitsForConnectivity = false
        session = URLSession(configuration: config)
    }

    func reachable() async -> Bool {
        var request = URLRequest(url: server.appendingPathComponent("locale.js"))
        request.timeoutInterval = 5
        request.httpShouldHandleCookies = false
        guard let (_, response) = try? await session.data(for: request),
              let http = response as? HTTPURLResponse else { return false }
        return http.statusCode == 200
    }

    func get<T: Decodable>(_ path: String) async throws -> T {
        try decode(try await send("GET", path, nil))
    }

    func post<T: Decodable>(_ path: String, _ body: [String: Any] = [:]) async throws -> T {
        try decode(try await send("POST", path, body))
    }

    func patch(_ path: String, _ body: [String: Any]) async throws {
        _ = try await send("PATCH", path, body)
    }

    private func decode<T: Decodable>(_ data: Data) throws -> T {
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw SettingsError.server("El servidor respondió algo inesperado.")
        }
    }

    private func send(_ method: String, _ path: String, _ body: [String: Any]?) async throws -> Data {
        guard let credential else { throw SettingsError.signedOut }
        var request = URLRequest(url: server.appendingPathComponent(path))
        request.httpMethod = method
        request.httpShouldHandleCookies = false
        request.setValue("\(credential.name)=\(credential.value)", forHTTPHeaderField: "Cookie")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        }
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw SettingsError.offline
        }
        guard let http = response as? HTTPURLResponse else { throw SettingsError.offline }
        guard (200..<300).contains(http.statusCode) else {
            if http.statusCode == 401 { throw SettingsError.unauthorized }
            let message = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["error"] as? String
            throw SettingsError.server(message ?? "El servidor respondió con el error \(http.statusCode).")
        }
        return data
    }
}
