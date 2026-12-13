// The folded sidebar's views as a native control on macOS 26 (Liquid Glass).
//
// WebKit's glass covers page content but cannot bend it, so the selection
// lens of the system's tab bars can't be had inside the page. Here the pill
// is SwiftUI, laid over the web view where the page's own pill is: the
// system's glass, the system's interactive lens over native icons, and
// spring animations of its own. The page tells it where to be and what is
// open (lp_rail_update); a choice goes back through lp_rail_on_select.
// Elsewhere (older macOS, Windows) the page's pill stays.

import AppKit
import SwiftUI

struct RailItem: Decodable {
    let symbol: String
    let label: String
}

/// What the page sends: where its pill is (CSS px from the web view's top
/// left), how it is laid out, what is open, and the colours to use.
struct RailState: Decodable, Equatable {
    static func == (a: RailState, b: RailState) -> Bool { a.raw == b.raw }

    var raw = ""
    let visible: Bool
    let x: Double
    let y: Double
    let w: Double
    let h: Double
    /// Item size, the gap between items and the inset of the first one.
    let item: Double
    let gap: Double
    let pad: Double
    let radius: Double
    let items: [RailItem]
    let active: Int
    let dark: Bool
    let accent: [Double]
    let text: [Double]
    /// CI screenshots: hold the lens at this point (from the pill's top), and
    /// which glass to make it of ("clear", "regular", "container").
    let hold: Double?
    let variant: String?

    enum CodingKeys: String, CodingKey {
        case visible, x, y, w, h, item, gap, pad, radius, items, active, dark, accent, text, hold, variant
    }
}

public typealias RailSelect = @convention(c) (Int32) -> Void
nonisolated(unsafe) var railSelect: RailSelect?

@MainActor
final class RailModel: ObservableObject {
    @Published var state: RailState?
    /// The open item: the page's, or the one just chosen here.
    @Published var active = -1
    /// Pressed: the lens's centre from the pill's top.
    @Published var lensY: CGFloat = 0
    @Published var pressed = false
    var held = false
}

extension Color {
    init(rgb: [Double]) {
        let c = rgb + [0, 0, 0, 1]
        self.init(.sRGB, red: c[0], green: c[1], blue: c[2], opacity: rgb.count > 3 ? c[3] : 1)
    }
}

@available(macOS 26.0, *)
struct RailView: View {
    @ObservedObject var model: RailModel
    let margin: CGFloat
    static let lensOpacity = 0.8

    private func center(_ s: RailState, _ i: Int) -> CGFloat {
        CGFloat(s.pad + s.item / 2 + Double(i) * (s.item + s.gap))
    }

    private func nearest(_ s: RailState, _ y: CGFloat) -> Int {
        let i = ((Double(y) - s.pad - s.item / 2) / (s.item + s.gap)).rounded()
        return max(0, min(s.items.count - 1, Int(i)))
    }

    /// The lens's centre for a pointer at y: between the first and last item,
    /// with a little give past them.
    private func follow(_ s: RailState, _ y: CGFloat) -> CGFloat {
        let lo = center(s, 0)
        let hi = center(s, s.items.count - 1)
        if y < lo { return lo - min(8, (lo - y) / 4) }
        if y > hi { return hi + min(8, (y - hi) / 4) }
        return y
    }

    var body: some View {
        if let s = model.state, !s.items.isEmpty {
            pill(s)
        }
    }

    @ViewBuilder
    private func pill(_ s: RailState) -> some View {
        let variant = s.variant ?? "clear"
        if variant == "container" {
            GlassEffectContainer(spacing: 0) { content(s, variant) }
        } else {
            content(s, variant)
        }
    }

    private func content(_ s: RailState, _ variant: String) -> some View {
        let w = CGFloat(s.w)
        let h = CGFloat(s.h)
        let item = CGFloat(s.item)
        let accent = Color(rgb: s.accent)
        let text = Color(rgb: s.text)
        let target = model.pressed ? nearest(s, model.lensY) : model.active
        let rest = center(s, max(0, model.active))
        let lensW = w + 10
        let lensH = item + 16
        let lensY = model.pressed ? model.lensY : rest
        let lensGlass = variant == "regular" ? Glass.regular.interactive() : Glass.clear.interactive()

        return ZStack(alignment: .topLeading) {
            // The pill: the system's glass.
            Color.clear
                .frame(width: w, height: h)
                .glassEffect(.regular, in: .rect(cornerRadius: CGFloat(s.radius)))
                .offset(x: margin, y: margin)

            // At rest, a soft fill under the open item. It shows up on the
            // item at once, never sliding there.
            Capsule()
                .fill(accent.opacity(0.16))
                .frame(width: item, height: item)
                .offset(x: margin + (w - item) / 2, y: margin + rest - item / 2)
                .opacity(model.pressed || model.active < 0 ? 0 : 1)
                .transaction { $0.animation = nil }

            ForEach(Array(s.items.enumerated()), id: \.offset) { i, it in
                Image(systemName: it.symbol)
                    .symbolVariant(i == target ? .fill : .none)
                    .font(.system(size: item * 0.44, weight: .medium))
                    .foregroundStyle(i == target ? accent : text)
                    .frame(width: item, height: item)
                    .contentShape(Rectangle())
                    .help(it.label)
                    .offset(x: margin + (w - item) / 2, y: margin + center(s, i) - item / 2)
            }

            // Pressed: the system's lens lifts over the icons and follows.
            Color.clear
                .frame(width: lensW, height: lensH)
                .glassEffect(lensGlass, in: .capsule)
                .scaleEffect(model.pressed ? 1 : 0.6)
                // A little of the sharp icons below shows through: less blur.
                .opacity(model.pressed ? RailView.lensOpacity : 0)
                .offset(x: margin + (w - lensW) / 2, y: margin + lensY - lensH / 2)
                .allowsHitTesting(false)
        }
        .frame(width: w + 2 * margin, height: h + 2 * margin, alignment: .topLeading)
        .contentShape(Rectangle().inset(by: margin))
        .gesture(
            DragGesture(minimumDistance: 0, coordinateSpace: .local)
                .onChanged { v in
                    let y = v.location.y - margin
                    if !model.pressed {
                        model.pressed = true
                        model.lensY = center(s, nearest(s, y))
                    } else {
                        model.lensY = follow(s, y)
                    }
                }
                .onEnded { _ in
                    let i = nearest(s, model.lensY)
                    model.pressed = false
                    if i != model.active {
                        model.active = i
                        railSelect?(Int32(i))
                    }
                }
        )
        .environment(\.colorScheme, s.dark ? .dark : .light)
        .animation(.spring(response: 0.34, dampingFraction: 0.68), value: model.pressed)
        .animation(.spring(response: 0.4, dampingFraction: 0.72), value: model.active)
        .animation(.interactiveSpring(response: 0.16, dampingFraction: 0.86), value: model.lensY)
    }
}

/// Lets clicks outside the pill (the room left for the lens) through to the page.
@available(macOS 26.0, *)
final class RailHost: NSHostingView<RailView> {
    var margin: CGFloat = 0

    required init(rootView: RailView) {
        super.init(rootView: rootView)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("not used")
    }

    override func hitTest(_ point: NSPoint) -> NSView? {
        guard let parent = superview else { return nil }
        let p = convert(point, from: parent)
        guard bounds.insetBy(dx: margin, dy: margin).contains(p) else { return nil }
        return super.hitTest(point)
    }

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

@available(macOS 26.0, *)
@MainActor
enum Rail {
    static let margin: CGFloat = 14
    static let model = RailModel()
    static var host: RailHost?

    static func update(web: NSView, state s: RailState) {
        guard let parent = web.superview else { return }
        let host: RailHost
        if let h = Rail.host {
            host = h
        } else {
            host = RailHost(rootView: RailView(model: model, margin: margin))
            host.margin = margin
            Rail.host = host
        }
        if host.superview !== parent {
            host.removeFromSuperview()
            parent.addSubview(host, positioned: .above, relativeTo: web)
        }
        // CSS px are points; the page's y runs down from the web view's top.
        let r = web.isFlipped
            ? NSRect(x: s.x, y: s.y, width: s.w, height: s.h)
            : NSRect(x: s.x, y: Double(web.bounds.height) - s.y - s.h, width: s.w, height: s.h)
        host.frame = parent.convert(r, from: web).insetBy(dx: -margin, dy: -margin)
        host.autoresizingMask = parent.isFlipped ? [.maxYMargin] : [.minYMargin]
        host.isHidden = !s.visible

        if model.state != s { model.state = s }
        if let hold = s.hold {
            model.held = true
            model.pressed = true
            model.lensY = CGFloat(hold)
        } else if model.held {
            model.held = false
            model.pressed = false
        }
        if !model.pressed && model.active != s.active { model.active = s.active }
        if !s.visible && model.pressed && !model.held { model.pressed = false }
    }
}

@_cdecl("lp_rail_available")
public func lpRailAvailable() -> Bool {
    if #available(macOS 26.0, *) { return true }
    return false
}

@_cdecl("lp_rail_on_select")
public func lpRailOnSelect(_ select: RailSelect?) {
    railSelect = select
}

/// Called on the main thread with the WKWebView and the page's state as JSON.
@_cdecl("lp_rail_update")
public func lpRailUpdate(_ webview: UnsafeMutableRawPointer, _ json: UnsafePointer<CChar>) {
    guard #available(macOS 26.0, *) else { return }
    let text = String(cString: json)
    guard var s = try? JSONDecoder().decode(RailState.self, from: Data(text.utf8)) else { return }
    s.raw = text
    let state = s
    MainActor.assumeIsolated {
        let web = Unmanaged<NSView>.fromOpaque(webview).takeUnretainedValue()
        Rail.update(web: web, state: state)
    }
}
