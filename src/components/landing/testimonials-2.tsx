export default function TestimonialSection({ testimonials }: { testimonials: Array<{ author: string; role: string; text: string }> }) {
    return (
        <section>
            <div className="py-12 md:py-24">
                <div className="@container mx-auto w-full max-w-5xl px-4 md:px-6">
                    <div className="mb-12">
                        <h2 className="text-foreground text-3xl">From recent reviews</h2>
                        <p className="text-muted-foreground my-4 text-balance text-lg">Published reviews from real shipments.</p>
                    </div>
                    <div className="@lg:grid-cols-2 @3xl:grid-cols-3 grid gap-6">
                        {testimonials.map((t, index) => (
                            <figure key={index}>
                                <blockquote className="bg-background ring-foreground/10 rounded-2xl border border-transparent px-4 py-3 ring-1">
                                    <p className="text-foreground">{t.text}</p>
                                </blockquote>
                                <figcaption className="mt-4 flex items-center gap-2">
                                    <span className="text-foreground text-sm font-medium">{t.author}</span>
                                    <span aria-hidden className="bg-foreground/25 size-1 rounded-full"></span>
                                    <span className="text-muted-foreground text-sm">{t.role}</span>
                                </figcaption>
                            </figure>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    )
}
