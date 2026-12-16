class ResizeObserverStub {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
}

if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
}

if (typeof window.matchMedia !== "function") {
    window.matchMedia = (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    });
}

// jsdom does not always emit scroll when scrollLeft or scrollTop is assigned.
// Browsers do. Dispatch so persistence tests follow that behavior.
for (const property of ["scrollLeft", "scrollTop"] as const) {
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, property);
    if (!descriptor?.get || !descriptor.set) continue;
    const getter = descriptor.get;
    const setter = descriptor.set;
    Object.defineProperty(Element.prototype, property, {
        configurable: true,
        enumerable: descriptor.enumerable,
        get() {
            return getter.call(this);
        },
        set(value: number) {
            const previous = getter.call(this) as number;
            setter.call(this, value);
            if (getter.call(this) !== previous) {
                this.dispatchEvent(new Event("scroll"));
            }
        },
    });
}
