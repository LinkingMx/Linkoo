import AVFoundation
import Foundation
import UIKit

enum AppConfig {
    static let serverURL: URL = {
        var raw = Bundle.main.object(forInfoDictionaryKey: "LinkooServerURL") as? String ?? ""
        #if DEBUG
        if let override = ProcessInfo.processInfo.environment["LINKOO_SERVER_URL"], !override.isEmpty {
            raw = override
        }
        #endif
        return URL(string: raw) ?? URL(string: "https://example.invalid")!
    }()

    static let userAgentToken = "LinkooApp/1"

    static func isSameOrigin(scheme: String, host: String, port: Int) -> Bool {
        let server = serverURL
        guard let serverScheme = server.scheme?.lowercased(), let serverHost = server.host?.lowercased() else {
            return false
        }
        return scheme.lowercased() == serverScheme
            && host.lowercased() == serverHost
            && normalizedPort(port, scheme: scheme) == normalizedPort(server.port ?? 0, scheme: serverScheme)
    }

    static func isSameOrigin(_ url: URL) -> Bool {
        guard let scheme = url.scheme, let host = url.host else { return false }
        return isSameOrigin(scheme: scheme, host: host, port: url.port ?? 0)
    }

    private static func normalizedPort(_ port: Int, scheme: String) -> Int {
        if port != 0 { return port }
        return scheme.lowercased() == "https" ? 443 : 80
    }
}

enum AudioSetup {
    static func configure() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .allowBluetoothHFP])
        try? session.setAllowHapticsAndSystemSoundsDuringRecording(true)
    }
}

enum Brand {
    static let background = UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 0x14 / 255, green: 0x14 / 255, blue: 0x1C / 255, alpha: 1)
            : UIColor(red: 0xFA / 255, green: 0xF3 / 255, blue: 0xF3 / 255, alpha: 1)
    }
}
