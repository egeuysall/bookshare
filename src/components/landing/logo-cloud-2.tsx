export default function LogoCloud({ logos }: { logos: Array<{ id: string; name: string; url: string; logo: string | null }> }) {
    return (
        <section>
            <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
                <div className="flex flex-wrap items-center gap-4">
                    <p className="text-muted-foreground text-center">Shipping sponsored by:</p>
                    <div className="flex flex-wrap items-center justify-center gap-8">
                        {logos.map((l) => (
                            <a key={l.id} href={l.url || '/sponsors'} rel="noreferrer" className="inline-flex min-h-11 items-center">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {l.logo && <img src={l.logo} alt={l.name} className="h-8 w-auto object-contain" />}
                            </a>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    )
}
