import { Card } from '@/components/ui/card'

export default function StatsSection({ stats }: { stats: Array<{ value: string; label: string }> }) {
    return (
        <section className="bg-surface py-12 md:py-24">
            <div className="mx-auto max-w-5xl px-4 md:px-6">
                <Card className={`grid gap-1 divide-y py-0 *:py-8 *:text-center md:divide-x md:divide-y-0 ${stats.length === 1 ? '' : stats.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
                    {stats.map((s) => (
                        <div key={s.label}>
                            <div className="text-foreground space-y-1 text-5xl">{s.value}</div>
                            <p className="text-muted-foreground">{s.label}</p>
                        </div>
                    ))}
                </Card>
            </div>
        </section>
    )
}
