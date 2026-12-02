export default function Features({ items }: { items: Array<{ title: string; text: string }> }) {
    return (
        <section>
            <ul className="mx-auto w-full max-w-3xl px-4 py-8 md:px-6">
                {items.map((item) => (
                    <li key={item.title} className="grid gap-2 border-t py-6 md:grid-cols-3 md:gap-6">
                        <h2 className="font-semibold">{item.title}</h2>
                        <p className="text-muted-foreground md:col-span-2">{item.text}</p>
                    </li>
                ))}
            </ul>
        </section>
    )
}
