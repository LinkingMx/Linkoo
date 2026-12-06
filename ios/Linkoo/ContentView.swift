import SwiftUI
import WebKit

struct WebViewContainer: UIViewRepresentable {
    let webView: WKWebView

    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

struct ContentView: View {
    @StateObject private var controller = WebController()
    @ObservedObject private var store = ServerStore.shared

    var body: some View {
        ZStack {
            Color(Brand.background).ignoresSafeArea()
            if store.url == nil {
                ServerSetupView(initial: ServerStore.prefill) { url in
                    ServerStore.shared.save(url)
                    controller.load()
                }
            } else {
                WebViewContainer(webView: controller.webView)
                    .opacity(controller.isLoaded ? 1 : 0)
                    .ignoresSafeArea(.container, edges: .bottom)
                    .ignoresSafeArea(.keyboard)
            }
            if store.url != nil && !controller.isLoaded {
                if controller.hasFailed {
                    ConnectionErrorView(onRetry: controller.retry, onChangeServer: controller.resetServer)
                } else {
                    Image("BrandMark")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 96, height: 96)
                }
            }
        }
        .sheet(isPresented: $controller.showingSettings, onDismiss: controller.settingsClosed) {
            SettingsSheet(controller: controller)
        }
    }
}

struct ConnectionErrorView: View {
    let onRetry: () -> Void
    let onChangeServer: () -> Void

    var body: some View {
        VStack(spacing: 16) {
            Image("BrandMark")
                .resizable()
                .scaledToFit()
                .frame(width: 72, height: 72)
            Text("No se puede conectar con Linkoo")
                .font(.headline)
                .multilineTextAlignment(.center)
            Text("Revisa tu conexión o que Tailscale esté activo.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            Button("Reintentar", action: onRetry)
                .buttonStyle(.borderedProminent)
            Button("Cambiar servidor", action: onChangeServer)
        }
        .padding(32)
    }
}
