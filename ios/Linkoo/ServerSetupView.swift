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

    var body: some View {
        VStack(spacing: 16) {
            Image("BrandMark")
                .resizable()
                .scaledToFit()
                .frame(width: 72, height: 72)
            Text("Conecta tu Linkoo")
                .font(.title2.bold())
            TextField("https://tu-linkoo.ts.net", text: $address)
                .keyboardType(.URL)
                .textContentType(.URL)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .submitLabel(.go)
                .onSubmit(connect)
                .padding(12)
                .background(Color(.secondarySystemBackground))
                .disabled(isChecking)
            Text("La dirección te la da quien instaló tu Linkoo. Necesitas Tailscale activo.")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            if let errorMessage {
                Text(errorMessage)
                    .font(.footnote)
                    .foregroundStyle(.red)
                    .multilineTextAlignment(.center)
            }
            if isChecking {
                ProgressView("Verificando…")
            } else {
                Button("Conectar", action: connect)
                    .buttonStyle(.borderedProminent)
                    .disabled(address.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
        .padding(32)
        .frame(maxWidth: 480)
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
