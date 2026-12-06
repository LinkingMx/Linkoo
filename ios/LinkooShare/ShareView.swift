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

struct ShareView: View {
    @ObservedObject var model: ShareModel
    let onCancel: () -> Void
    let onDone: () -> Void

    @FocusState private var focused: Bool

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

    private var accent: Color { Color(red: 0x9E / 255, green: 0x4A / 255, blue: 0x55 / 255) }

    var body: some View {
        ZStack {
            paper.ignoresSafeArea()
            if model.phase == .sent {
                sentView
            } else {
                content
            }
        }
        .onAppear { focused = true }
    }

    private var sentView: some View {
        VStack(spacing: 12) {
            Image(systemName: "checkmark.circle.fill")
                .font(.system(size: 44))
                .foregroundStyle(accent)
            Text("Enviado a Linkoo ✓")
                .font(.system(.title3, weight: .bold))
                .foregroundStyle(ink)
        }
        .task {
            try? await Task.sleep(nanoseconds: 800_000_000)
            onDone()
        }
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 16) {
            header
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    previews
                    field
                    chips
                    if let message = model.errorMessage {
                        Label(message, systemImage: "exclamationmark.triangle.fill")
                            .font(.footnote)
                            .foregroundStyle(accent)
                    }
                }
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .padding(.horizontal, 20)
        .padding(.top, 12)
    }

    private var header: some View {
        HStack {
            Button("Cancelar", action: onCancel)
                .foregroundStyle(ink.opacity(0.7))
                .disabled(model.phase == .sending)
            Spacer()
            Text("Linkoo")
                .font(.system(.headline, weight: .bold))
                .foregroundStyle(ink)
            Spacer()
            Button(action: model.send) {
                if model.phase == .sending {
                    ProgressView().tint(ink)
                } else {
                    Text("Enviar").fontWeight(.bold)
                }
            }
            .foregroundStyle(model.canSend ? accent : ink.opacity(0.35))
            .disabled(!model.canSend)
        }
    }

    private var previews: some View {
        VStack(alignment: .leading, spacing: 8) {
            if model.loading {
                ProgressView().tint(ink)
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 10) {
                    ForEach(model.items.filter { $0.kind == .image || $0.kind == .file }) { item in
                        thumb(item)
                    }
                }
            }
            ForEach(model.items.filter { $0.kind == .url || $0.kind == .text }) { item in
                textPreview(item)
            }
        }
    }

    @ViewBuilder
    private func thumb(_ item: ShareItem) -> some View {
        if item.kind == .image, let image = item.thumbnail {
            Image(uiImage: image)
                .resizable()
                .scaledToFill()
                .frame(width: 84, height: 84)
                .clipped()
                .overlay(Rectangle().stroke(ink.opacity(0.4), lineWidth: 1))
        } else {
            VStack(spacing: 6) {
                Image(systemName: item.kind == .image ? "photo" : "doc.fill")
                    .font(.title2)
                    .foregroundStyle(ink)
                Text(item.name ?? "Archivo")
                    .font(.caption2)
                    .foregroundStyle(ink.opacity(0.7))
                    .lineLimit(2)
                    .multilineTextAlignment(.center)
            }
            .padding(6)
            .frame(width: 84, height: 84)
            .overlay(Rectangle().stroke(ink.opacity(0.4), lineWidth: 1))
        }
    }

    private func textPreview(_ item: ShareItem) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: item.kind == .url ? "link" : "text.alignleft")
                .foregroundStyle(ink.opacity(0.5))
            VStack(alignment: .leading, spacing: 2) {
                if item.kind == .url {
                    if let title = item.title, !title.isEmpty {
                        Text(title)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(ink)
                            .lineLimit(2)
                    }
                    Text(item.url?.absoluteString ?? "")
                        .font(.footnote)
                        .foregroundStyle(ink.opacity(0.7))
                        .lineLimit(2)
                } else {
                    Text(item.text ?? "")
                        .font(.footnote)
                        .foregroundStyle(ink.opacity(0.8))
                        .lineLimit(4)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(Rectangle().stroke(ink.opacity(0.4), lineWidth: 1))
    }

    private var field: some View {
        TextField("", text: $model.text, prompt: Text("¿Qué hago con esto?").foregroundStyle(ink.opacity(0.35)), axis: .vertical)
            .lineLimit(3...6)
            .focused($focused)
            .font(.body)
            .foregroundStyle(ink)
            .tint(accent)
            .disabled(model.phase == .sending)
            .padding(14)
            .background(paper)
            .overlay(Rectangle().stroke(ink.opacity(focused ? 1 : 0.4), lineWidth: focused ? 2 : 1.5))
    }

    private var chips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(suggestions, id: \.self) { suggestion in
                    Button {
                        model.text = suggestion
                    } label: {
                        Text(suggestion)
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(ink)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .overlay(Rectangle().stroke(ink.opacity(0.6), lineWidth: 1))
                    }
                    .disabled(model.phase == .sending)
                }
            }
        }
    }
}
