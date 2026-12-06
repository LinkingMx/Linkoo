import SwiftUI
import UIKit

@MainActor
final class ShareModel: ObservableObject {
    enum Phase: Equatable {
        case idle
        case sending
        case sent
    }

    @Published var items: [ShareItem] = []
    @Published var text = ""
    @Published var phase: Phase = .idle
    @Published var errorMessage: String?
    @Published var loading = true

    private let extensionItems: [NSExtensionItem]
    private var uploader: ShareUploader?

    init(extensionItems: [NSExtensionItem]) {
        self.extensionItems = extensionItems
        Task { await load() }
    }

    private func load() async {
        items = await ShareLoader.loadItems(extensionItems)
        loading = false
        if SharedStore.serverURL() == nil || SharedStore.credential() == nil {
            errorMessage = ShareError.notSignedIn.message
        }
    }

    var canSend: Bool {
        phase == .idle && !loading && !items.isEmpty
    }

    func send() {
        guard canSend else { return }
        guard let uploader = uploader ?? ShareUploader() else {
            errorMessage = ShareError.notSignedIn.message
            return
        }
        self.uploader = uploader
        errorMessage = nil
        phase = .sending
        let snapshot = items
        let message = text
        Task {
            do {
                try await uploader.send(items: snapshot, userText: message)
                phase = .sent
                UINotificationFeedbackGenerator().notificationOccurred(.success)
            } catch let error as ShareError {
                errorMessage = error.message
                phase = .idle
            } catch {
                errorMessage = ShareError.network.message
                phase = .idle
            }
        }
    }
}


struct FlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxWidth = proposal.width ?? .infinity
        var x: CGFloat = 0
        var y: CGFloat = 0
        var rowHeight: CGFloat = 0
        var width: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x > 0, x + size.width > maxWidth {
                y += rowHeight + spacing
                x = 0
                rowHeight = 0
            }
            x += size.width + spacing
            width = max(width, x - spacing)
            rowHeight = max(rowHeight, size.height)
        }
        return CGSize(width: width, height: y + rowHeight)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX
        var y = bounds.minY
        var rowHeight: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x > bounds.minX, x + size.width > bounds.maxX {
                y += rowHeight + spacing
                x = bounds.minX
                rowHeight = 0
            }
            view.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
        }
    }
}

struct ShareView: View {
    @ObservedObject var model: ShareModel
    let onCancel: () -> Void
    let onDone: () -> Void

    @FocusState private var focused: Bool
    @State private var pulse = false

    private let suggestions = ["Resúmelo", "Guárdalo en la bóveda", "Extrae los datos", "Agéndalo"]

    private var ink: Color {
        Color(UIColor { $0.userInterfaceStyle == .dark
            ? UIColor(red: 0xFA / 255, green: 0xF3 / 255, blue: 0xF3 / 255, alpha: 1)
            : UIColor(red: 0x31 / 255, green: 0x26 / 255, blue: 0x3B / 255, alpha: 1) })
    }

    private var paper: Color {
        Color(UIColor { $0.userInterfaceStyle == .dark
            ? UIColor(red: 0x14 / 255, green: 0x14 / 255, blue: 0x1C / 255, alpha: 1)
            : UIColor(red: 0xFA / 255, green: 0xF3 / 255, blue: 0xF3 / 255, alpha: 1) })
    }

    private var softPink: Color {
        Color(UIColor { $0.userInterfaceStyle == .dark
            ? UIColor(red: 0xF5 / 255, green: 0xC0 / 255, blue: 0xC0 / 255, alpha: 0.22)
            : UIColor(red: 0xF5 / 255, green: 0xC0 / 255, blue: 0xC0 / 255, alpha: 1) })
    }

    private var accent: Color { Color(red: 0x9E / 255, green: 0x4A / 255, blue: 0x55 / 255) }

    private var sending: Bool { model.phase == .sending }
    private var sent: Bool { model.phase == .sent }

    var body: some View {
        ZStack {
            paper.ignoresSafeArea()
            VStack(spacing: 0) {
                navBar
                ScrollView {
                    VStack(alignment: .leading, spacing: 24) {
                        attachments
                        prompt
                        suggestionsSection
                    }
                    .padding(.horizontal, 20)
                    .padding(.top, 8)
                    .padding(.bottom, 16)
                }
                .scrollDismissesKeyboard(.interactively)
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { bottomBar }
        .onAppear { focused = true }
        .onChange(of: model.phase) { _, phase in
            if phase == .sent {
                Task {
                    try? await Task.sleep(nanoseconds: 800_000_000)
                    onDone()
                }
            }
        }
    }

    private func eyebrow(_ text: String) -> some View {
        Text(text)
            .font(.system(size: 11, weight: .semibold, design: .monospaced))
            .tracking(1.2)
            .foregroundStyle(ink.opacity(0.6))
    }

    private var navBar: some View {
        ZStack {
            HStack(spacing: 8) {
                Image("BrandMark")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 22, height: 22)
                Text("Compartir con Linkoo")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            HStack {
                Button("Cancelar", action: onCancel)
                    .foregroundStyle(ink.opacity(0.6))
                    .disabled(sending)
                Spacer()
            }
        }
        .padding(.horizontal, 20)
        .frame(height: 52)
    }

    private var countLabel: String {
        let n = model.items.count
        guard n > 0 else { return "VAS A ENVIAR" }
        let kinds = Set(model.items.map { $0.kind })
        let word: String
        if kinds == [.image] {
            word = n == 1 ? "FOTO" : "FOTOS"
        } else if kinds == [.url] {
            word = n == 1 ? "ENLACE" : "ENLACES"
        } else if kinds == [.file] {
            word = n == 1 ? "ARCHIVO" : "ARCHIVOS"
        } else if kinds == [.text] {
            word = n == 1 ? "TEXTO" : "TEXTOS"
        } else {
            word = n == 1 ? "ELEMENTO" : "ELEMENTOS"
        }
        return "VAS A ENVIAR · \(n) \(word)"
    }

    private var attachments: some View {
        VStack(alignment: .leading, spacing: 10) {
            eyebrow(countLabel)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 10) {
                    if model.loading {
                        placeholderTile
                        placeholderTile
                    } else {
                        ForEach(model.items) { item in
                            tile(item)
                        }
                    }
                }
                .padding(.vertical, 1)
            }
        }
    }

    private var placeholderTile: some View {
        Rectangle()
            .fill(ink.opacity(0.1))
            .frame(width: 96, height: 96)
            .overlay(Rectangle().stroke(ink.opacity(0.25), lineWidth: 1))
            .opacity(pulse ? 0.4 : 1)
            .animation(.easeInOut(duration: 0.8).repeatForever(autoreverses: true), value: pulse)
            .onAppear { pulse = true }
    }

    @ViewBuilder
    private func tile(_ item: ShareItem) -> some View {
        if item.kind == .image, let image = item.thumbnail {
            Image(uiImage: image)
                .resizable()
                .scaledToFill()
                .frame(width: 96, height: 96)
                .clipped()
                .overlay(Rectangle().stroke(ink, lineWidth: 1))
        } else {
            VStack(spacing: 6) {
                Image(systemName: icon(for: item))
                    .font(.title2)
                    .foregroundStyle(ink)
                Text(label(for: item))
                    .font(.caption)
                    .foregroundStyle(ink)
                    .lineLimit(2)
                    .multilineTextAlignment(.center)
            }
            .padding(6)
            .frame(width: 96, height: 96)
            .background(softPink)
            .overlay(Rectangle().stroke(ink, lineWidth: 1))
        }
    }

    private func icon(for item: ShareItem) -> String {
        switch item.kind {
        case .image: return "photo"
        case .file: return "doc.fill"
        case .url: return "globe"
        case .text: return "quote.opening"
        }
    }

    private func label(for item: ShareItem) -> String {
        switch item.kind {
        case .url:
            return item.url?.host ?? item.url?.absoluteString ?? item.title ?? "Enlace"
        case .text:
            return String((item.text ?? item.title ?? "Texto").prefix(60))
        default:
            return item.name ?? "Archivo"
        }
    }

    private var prompt: some View {
        VStack(alignment: .leading, spacing: 10) {
            eyebrow("¿QUÉ HAGO CON ESTO?")
            TextField("", text: $model.text, prompt: Text("Ej. registra este gasto, resúmelo…").foregroundColor(ink.opacity(0.45)), axis: .vertical)
                .lineLimit(3...6)
                .focused($focused)
                .foregroundStyle(ink)
                .tint(accent)
                .disabled(sending)
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(paper)
                .overlay(Rectangle().stroke(ink, lineWidth: focused ? 2 : 1.5))
        }
    }

    private var suggestionsSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            eyebrow("SUGERENCIAS")
            FlowLayout(spacing: 8) {
                ForEach(suggestions, id: \.self) { suggestion in
                    let selected = model.text == suggestion
                    Button {
                        UIImpactFeedbackGenerator(style: .light).impactOccurred()
                        model.text = suggestion
                    } label: {
                        Text(suggestion)
                            .font(.subheadline)
                            .foregroundStyle(selected ? paper : ink)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(selected ? ink : Color.clear)
                            .overlay(Rectangle().stroke(ink, lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                    .disabled(sending)
                }
            }
        }
    }

    private var bottomBar: some View {
        VStack(spacing: 10) {
            Button(action: model.send) {
                HStack(spacing: 8) {
                    if sending {
                        ProgressView().tint(paper)
                        Text("Enviando…")
                    } else if sent {
                        Image(systemName: "checkmark")
                        Text("Enviado")
                    } else {
                        Image(systemName: "paperplane.fill")
                        Text("Enviar a Linkoo")
                    }
                }
                .font(.system(size: 17, weight: .semibold))
                .foregroundStyle(sent ? ink : paper)
                .frame(maxWidth: .infinity)
                .frame(height: 52)
                .background(sent ? softPink : ink)
                .overlay(Rectangle().stroke(ink, lineWidth: sent ? 1 : 0))
            }
            .buttonStyle(.plain)
            .disabled(!model.canSend)
            .opacity(model.canSend || sending || sent ? 1 : 0.35)

            if let message = model.errorMessage {
                Label(message, systemImage: "exclamationmark.triangle.fill")
                    .font(.caption)
                    .foregroundStyle(accent)
                    .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                Label("Te avisaremos cuando Linkoo termine.", systemImage: "bell")
                    .font(.caption)
                    .foregroundStyle(ink.opacity(0.55))
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 12)
        .padding(.bottom, 8)
        .background(paper)
        .overlay(alignment: .top) { Rectangle().fill(ink.opacity(0.12)).frame(height: 1) }
    }
}
