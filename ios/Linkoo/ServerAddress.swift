import Foundation

enum ServerAddressError: Error, Equatable {
    case invalid
    case insecure
    case unreachable
    case notLinkoo
    case failed

    var message: String {
        switch self {
        case .invalid: return "Esa dirección no es válida. Revisa que esté bien escrita."
        case .insecure: return "Esa dirección no usa HTTPS. Pide la dirección segura de tu Linkoo."
        case .unreachable: return "No hay conexión con ese servidor. Revisa tu internet y que Tailscale esté activo."
        case .notLinkoo: return "Esa dirección responde, pero no parece un servidor Linkoo."
        case .failed: return "No se pudo verificar el servidor. Intenta de nuevo."
        }
    }
}

enum ServerAddress {
    static func normalize(_ input: String, allowInsecureLocal: Bool) -> Result<URL, ServerAddressError> {
        let trimmed = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, !trimmed.contains(where: \.isWhitespace) else { return .failure(.invalid) }
        let withScheme = trimmed.contains("://") ? trimmed : "https://" + trimmed
        guard let parsed = URLComponents(string: withScheme),
              let scheme = parsed.scheme?.lowercased(),
              scheme == "https" || scheme == "http",
              let host = parsed.host?.lowercased(), !host.isEmpty else { return .failure(.invalid) }
        if scheme == "http" && !(allowInsecureLocal && isLocalHost(host)) {
            return .failure(.insecure)
        }
        var origin = URLComponents()
        origin.scheme = scheme
        origin.host = host
        origin.port = parsed.port
        guard let url = origin.url else { return .failure(.invalid) }
        return .success(url)
    }

    static func isLocalHost(_ host: String) -> Bool {
        host == "localhost" || host == "127.0.0.1" || host.hasSuffix(".local")
    }

    static func isLinkooLocale(status: Int, body: Data) -> Bool {
        guard status == 200, let text = String(data: body, encoding: .utf8) else { return false }
        return text.contains("documentElement.lang")
    }

    static func error(for error: Error) -> ServerAddressError {
        guard let code = (error as? URLError)?.code else { return .failed }
        switch code {
        case .notConnectedToInternet, .cannotFindHost, .cannotConnectToHost, .timedOut,
             .networkConnectionLost, .dnsLookupFailed, .internationalRoamingOff, .dataNotAllowed:
            return .unreachable
        default:
            return .failed
        }
    }

    static func verify(_ origin: URL) async -> ServerAddressError? {
        var request = URLRequest(url: origin.appendingPathComponent("locale.js"))
        request.timeoutInterval = 8
        request.cachePolicy = .reloadIgnoringLocalCacheData
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = 8
        configuration.timeoutIntervalForResource = 8
        let session = URLSession(configuration: configuration)
        do {
            let (data, response) = try await session.data(for: request)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            return isLinkooLocale(status: status, body: data) ? nil : .notLinkoo
        } catch {
            return Self.error(for: error)
        }
    }
}
