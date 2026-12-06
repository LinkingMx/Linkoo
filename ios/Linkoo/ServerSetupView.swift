import SwiftUI

struct ServerSetupView: View {
    @State private var address: String
    @State private var isChecking = false
    @State private var errorMessage: String?
    let onConnected: (URL) -> Void

    init(initial: String, onConnected: @escaping (URL) -> Void) {
        _address = State(initialValue: initial)
        self.onConnected = onConnected
    }

    @FocusState private var focused: Bool

    private var ink: Color {
        Color(UIColor { $0.userInterfaceStyle == .dark
            ? UIColor(red: 0xFA / 255, green: 0xF3 / 255, blue: 0xF3 / 255, alpha: 1)
            : UIColor(red: 0x31 / 255, green: 0x26 / 255, blue: 0x3B / 255, alpha: 1) })
    }

    private var paper: Color { Color(Brand.background) }

    private var accent: Color { Color(red: 0x9E / 255, green: 0x4A / 255, blue: 0x55 / 255) }

    private var canConnect: Bool {
        !isChecking && !address.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            Image("BrandMark")
                .resizable()
                .scaledToFit()
                .frame(width: 64, height: 64)
            VStack(alignment: .leading, spacing: 8) {
                Text("Conecta tu Linkoo")
                    .font(.system(.largeTitle, weight: .bold))
                    .foregroundStyle(ink)
                Text("Escribe la dirección de tu servidor. Te la da quien instaló tu Linkoo; necesitas Tailscale activo.")
                    .font(.subheadline)
                    .foregroundStyle(ink.opacity(0.7))
            }
            VStack(alignment: .leading, spacing: 8) {
                Text("DIRECCIÓN DEL SERVIDOR")
                    .font(.system(.caption, design: .monospaced, weight: .semibold))
                    .foregroundStyle(ink.opacity(0.7))
                HStack(spacing: 10) {
                    Image(systemName: "link")
                        .foregroundStyle(ink.opacity(0.5))
                    TextField("", text: $address, prompt: Text("tu-linkoo.ts.net").foregroundStyle(ink.opacity(0.35)))
                        .keyboardType(.URL)
                        .textContentType(.URL)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .submitLabel(.go)
                        .onSubmit(connect)
                        .focused($focused)
                        .font(.body)
                        .foregroundStyle(ink)
                        .tint(accent)
                        .disabled(isChecking)
                    if !address.isEmpty && !isChecking {
                        Button {
                            address = ""
                            errorMessage = nil
                        } label: {
                            Image(systemName: "xmark.circle.fill")
                                .foregroundStyle(ink.opacity(0.35))
                        }
                        .accessibilityLabel("Borrar dirección")
                    }
                }
                .padding(.horizontal, 14)
                .frame(height: 52)
                .background(paper)
                .overlay(
                    Rectangle().stroke(
                        errorMessage != nil ? accent : ink.opacity(focused ? 1 : 0.4),
                        lineWidth: focused || errorMessage != nil ? 2 : 1.5
                    )
                )
                .contentShape(Rectangle())
                .onTapGesture { focused = true }
                if let errorMessage {
                    Label(errorMessage, systemImage: "exclamationmark.triangle.fill")
                        .font(.footnote)
                        .foregroundStyle(accent)
                }
            }
            Button(action: connect) {
                HStack(spacing: 8) {
                    if isChecking {
                        ProgressView().tint(paper)
                        Text("Verificando…")
                    } else {
                        Text("Conectar")
                    }
                }
                .font(.headline)
                .foregroundStyle(paper)
                .frame(maxWidth: .infinity)
                .frame(height: 52)
                .background(ink.opacity(canConnect || isChecking ? 1 : 0.35))
            }
            .disabled(!canConnect)
            if let privacyURL = URL(string: "https://linking.com.mx/linkoo/privacidad") {
                Link("Aviso de privacidad", destination: privacyURL)
                    .font(.footnote)
                    .foregroundStyle(ink.opacity(0.7))
            }
        }
        .padding(.horizontal, 28)
        .frame(maxWidth: 480)
        .onAppear { if address.isEmpty { focused = true } }
    }

    private func connect() {
        guard !isChecking else { return }
        errorMessage = nil
        #if DEBUG
        let allowInsecure = true
        #else
        let allowInsecure = false
        #endif
        switch ServerAddress.normalize(address, allowInsecureLocal: allowInsecure) {
        case .failure(let error):
            errorMessage = error.message
        case .success(let origin):
            isChecking = true
            Task {
                let failure = await ServerAddress.verify(origin)
                isChecking = false
                if let failure {
                    errorMessage = failure.message
                } else {
                    onConnected(origin)
                }
            }
        }
    }
}
