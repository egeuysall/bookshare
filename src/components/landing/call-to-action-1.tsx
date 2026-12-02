import { Button } from '@/components/ui/button'
import Link from 'next/link'

export default function CallToAction({ title, primary, secondary }: { title: string; primary: { href: string; label: string }; secondary: { href: string; label: string } }) {
    return (
        <section>
            <div className="py-12 md:py-24">
                <div className="mx-auto max-w-5xl px-4 md:px-6">
                    <div className="space-y-6 text-center">
                        <h2 className="text-foreground text-balance text-3xl">{title}</h2>
                        <div className="flex justify-center gap-3">
                            <Button asChild size="lg"><Link href={primary.href}>{primary.label}</Link></Button>
                            <Button asChild variant="outline" size="lg"><Link href={secondary.href}>{secondary.label}</Link></Button>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}
