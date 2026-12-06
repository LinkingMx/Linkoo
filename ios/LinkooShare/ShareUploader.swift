import Foundation
import ImageIO
import UIKit
import UniformTypeIdentifiers

enum ShareError: Error {
    case notSignedIn
    case unauthorized
    case consentRequired
    case noModel
    case tooLarge
    case network
    case server
    case unreadable

    var message: String {
        switch self {
        case .notSignedIn: return "Abre Linkoo e inicia sesión"
        case .unauthorized: return "Vuelve a iniciar sesión en Linkoo"
        case .consentRequired: return "Abre Linkoo y acepta el uso de datos"
        case .noModel: return "Configura un modelo en Linkoo"
        case .tooLarge: return "Archivo demasiado grande"
        case .network: return "No se pudo conectar. Revisa tu conexión o Tailscale"
        case .server: return "Linkoo no pudo recibirlo. Inténtalo de nuevo"
        case .unreadable: return "No se pudo leer lo que compartiste"
        }
    }
}

enum ShareKind {
    case image
    case file
    case url
    case text
}

struct ShareItem: Identifiable {
    let id = UUID()
    let kind: ShareKind
    let provider: NSItemProvider
    let title: String?
    var name: String?
    var url: URL?
    var text: String?
    var thumbnail: UIImage?
}

enum ShareLoader {
    static let maxUploadBytes: Int64 = 90 * 1024 * 1024

    static func classify(_ provider: NSItemProvider) -> ShareKind? {
        if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) { return .image }
        if provider.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier) { return .file }
        if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) { return .url }
        if provider.hasItemConformingToTypeIdentifier(UTType.data.identifier)
            && !provider.hasItemConformingToTypeIdentifier(UTType.text.identifier) { return .file }
        if provider.hasItemConformingToTypeIdentifier(UTType.text.identifier) { return .text }
        return nil
    }

    static func loadItems(_ extensionItems: [NSExtensionItem]) async -> [ShareItem] {
        var result: [ShareItem] = []
        for extensionItem in extensionItems {
            let title = extensionItem.attributedTitle?.string ?? extensionItem.attributedContentText?.string
            for provider in extensionItem.attachments ?? [] {
                guard let kind = classify(provider) else { continue }
                var item = ShareItem(kind: kind, provider: provider, title: title)
                switch kind {
                case .image:
                    item.thumbnail = await thumbnail(provider)
                    item.name = provider.suggestedName
                case .file:
                    item.name = provider.suggestedName ?? "Archivo"
                case .url:
                    item.url = await loadURL(provider)
                    if item.url == nil { continue }
                    if let url = item.url, url.isFileURL {
                        result.append(ShareItem(kind: .file, provider: provider, title: nil, name: url.lastPathComponent))
                        continue
                    }
                case .text:
                    item.text = await loadText(provider)
                    if item.text == nil { continue }
                }
                result.append(item)
            }
        }
        return result
    }

    static func loadURL(_ provider: NSItemProvider) async -> URL? {
        await withCheckedContinuation { cont in
            provider.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { value, _ in
                if let url = value as? URL { cont.resume(returning: url) }
                else if let s = value as? String { cont.resume(returning: URL(string: s)) }
                else { cont.resume(returning: nil) }
            }
        }
    }

    static func loadText(_ provider: NSItemProvider) async -> String? {
        await withCheckedContinuation { cont in
            provider.loadItem(forTypeIdentifier: UTType.text.identifier, options: nil) { value, _ in
                if let s = value as? String { cont.resume(returning: s) }
                else if let url = value as? URL { cont.resume(returning: url.absoluteString) }
                else if let d = value as? Data { cont.resume(returning: String(data: d, encoding: .utf8)) }
                else { cont.resume(returning: nil) }
            }
        }
    }

    static func thumbnail(_ provider: NSItemProvider) async -> UIImage? {
        await withCheckedContinuation { cont in
            provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, _ in
                guard let url, let cg = downsample(url, maxPixel: 240) else {
                    cont.resume(returning: nil)
                    return
                }
                cont.resume(returning: UIImage(cgImage: cg))
            }
        }
    }

    static func downsample(_ url: URL, maxPixel: Int) -> CGImage? {
        let opts: [CFString: Any] = [kCGImageSourceShouldCache: false]
        guard let source = CGImageSourceCreateWithURL(url as CFURL, opts as CFDictionary) else { return nil }
        let thumbOpts: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixel,
        ]
        return CGImageSourceCreateThumbnailAtIndex(source, 0, thumbOpts as CFDictionary)
    }
}

struct PreparedFile {
    let url: URL
    let name: String
    let mime: String
}

final class ShareUploader {
    private let server: URL
    private let credential: SharedCredential
    private let session: URLSession
    private let workDir: URL
    private let clientMessageId = UUID()
    private var uploaded: [UUID: String] = [:]

    init?() {
        guard let server = SharedStore.serverURL(), let credential = SharedStore.credential() else { return nil }
        self.server = server
        self.credential = credential
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieAcceptPolicy = .never
        config.timeoutIntervalForRequest = 120
        config.waitsForConnectivity = false
        session = URLSession(configuration: config)
        workDir = FileManager.default.temporaryDirectory.appendingPathComponent("linkoo-share-\(UUID().uuidString)", isDirectory: true)
        try? FileManager.default.createDirectory(at: workDir, withIntermediateDirectories: true)
    }

    deinit {
        try? FileManager.default.removeItem(at: workDir)
    }

    func send(items: [ShareItem], userText: String) async throws {
        var ids: [String] = []
        var lines: [String] = []
        let trimmed = userText.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty { lines.append(trimmed) }
        for item in items {
            switch item.kind {
            case .url:
                if let url = item.url {
                    var line = url.absoluteString
                    if let title = item.title, !title.isEmpty, title != line { line = "\(title)\n\(line)" }
                    lines.append(line)
                }
            case .text:
                if let text = item.text { lines.append(text) }
            case .image, .file:
                if let cached = uploaded[item.id] {
                    ids.append(cached)
                    continue
                }
                let id = try await upload(item)
                uploaded[item.id] = id
                ids.append(id)
            }
        }
        try await postMessage(text: lines.joined(separator: "\n\n"), attachmentIds: ids)
    }

    private func prepare(_ item: ShareItem) async throws -> PreparedFile {
        let dir = workDir
        let result: Result<PreparedFile, ShareError> = await withCheckedContinuation { cont in
            if item.kind == .image {
                item.provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, _ in
                    guard let url, let cg = ShareLoader.downsample(url, maxPixel: 2048) else {
                        cont.resume(returning: .failure(.unreadable))
                        return
                    }
                    let out = dir.appendingPathComponent("\(UUID().uuidString).jpg")
                    guard let dest = CGImageDestinationCreateWithURL(out as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else {
                        cont.resume(returning: .failure(.unreadable))
                        return
                    }
                    CGImageDestinationAddImage(dest, cg, [kCGImageDestinationLossyCompressionQuality: 0.85] as CFDictionary)
                    guard CGImageDestinationFinalize(dest) else {
                        cont.resume(returning: .failure(.unreadable))
                        return
                    }
                    var base = (item.name ?? "foto") as NSString
                    base = base.deletingPathExtension as NSString
                    cont.resume(returning: .success(PreparedFile(url: out, name: "\(base).jpg", mime: "image/jpeg")))
                }
            } else {
                let type = item.provider.hasItemConformingToTypeIdentifier(UTType.data.identifier)
                    ? UTType.data.identifier : UTType.item.identifier
                item.provider.loadFileRepresentation(forTypeIdentifier: type) { url, _ in
                    guard let url else {
                        cont.resume(returning: .failure(.unreadable))
                        return
                    }
                    let name = url.lastPathComponent
                    let out = dir.appendingPathComponent(UUID().uuidString + "-" + name)
                    do {
                        try FileManager.default.copyItem(at: url, to: out)
                    } catch {
                        cont.resume(returning: .failure(.unreadable))
                        return
                    }
                    let mime = UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
                    cont.resume(returning: .success(PreparedFile(url: out, name: name, mime: mime)))
                }
            }
        }
        return try result.get()
    }

    private func upload(_ item: ShareItem) async throws -> String {
        let file = try await prepare(item)
        defer { try? FileManager.default.removeItem(at: file.url) }
        let size = (try? FileManager.default.attributesOfItem(atPath: file.url.path)[.size] as? Int64) ?? 0
        if size > ShareLoader.maxUploadBytes { throw ShareError.tooLarge }

        let boundary = "linkoo-\(UUID().uuidString)"
        let bodyURL = workDir.appendingPathComponent("\(UUID().uuidString).body")
        defer { try? FileManager.default.removeItem(at: bodyURL) }
        try writeMultipart(file: file, boundary: boundary, to: bodyURL)

        var request = authorized(path: "/api/uploads")
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        let (data, response) = try await perform { try await self.session.upload(for: request, fromFile: bodyURL) }
        try check(response, data: data)
        guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let id = json["id"] as? String else { throw ShareError.server }
        return id
    }

    private func writeMultipart(file: PreparedFile, boundary: String, to dest: URL) throws {
        FileManager.default.createFile(atPath: dest.path, contents: nil)
        let out = try FileHandle(forWritingTo: dest)
        defer { try? out.close() }
        let safeName = file.name.replacingOccurrences(of: "\"", with: "_").replacingOccurrences(of: "\r", with: "_").replacingOccurrences(of: "\n", with: "_")
        let head = "--\(boundary)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"\(safeName)\"\r\nContent-Type: \(file.mime)\r\n\r\n"
        try out.write(contentsOf: Data(head.utf8))
        let input = try FileHandle(forReadingFrom: file.url)
        defer { try? input.close() }
        while let chunk = try input.read(upToCount: 1 << 20), !chunk.isEmpty {
            try out.write(contentsOf: chunk)
        }
        try out.write(contentsOf: Data("\r\n--\(boundary)--\r\n".utf8))
    }

    private func postMessage(text: String, attachmentIds: [String]) async throws {
        var request = authorized(path: "/api/messages")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = [
            "text": text,
            "attachmentIds": attachmentIds,
            "clientMessageId": clientMessageId.uuidString.lowercased(),
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await perform { try await self.session.data(for: request) }
        try check(response, data: data)
    }

    private func authorized(path: String) -> URLRequest {
        var request = URLRequest(url: server.appendingPathComponent(path))
        request.httpMethod = "POST"
        request.httpShouldHandleCookies = false
        request.setValue("\(credential.name)=\(credential.value)", forHTTPHeaderField: "Cookie")
        return request
    }

    private func perform(_ work: () async throws -> (Data, URLResponse)) async throws -> (Data, URLResponse) {
        do {
            return try await work()
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            throw ShareError.network
        }
    }

    private func check(_ response: URLResponse, data: Data) throws {
        guard let http = response as? HTTPURLResponse else { throw ShareError.server }
        switch http.statusCode {
        case 200..<300: return
        case 401: throw ShareError.unauthorized
        case 409:
            if String(decoding: data, as: UTF8.self).contains("ai_consent_required") { throw ShareError.consentRequired }
            throw ShareError.server
        case 413: throw ShareError.tooLarge
        case 503: throw ShareError.noModel
        default: throw ShareError.server
        }
    }
}
