'use client'

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import Link from 'next/link'

export default function FAQs({ items, heading = 'Questions', intro = 'Short answers about how this works', level = 'h2' }: { items: Array<{ heading: string; body: string }>; heading?: string; intro?: string; level?: 'h1' | 'h2' }) {
    const Heading = level
    const contact = (
        <>
            Something else?{' '}
            <Link href="/report" className="font-medium underline underline-offset-4">Send it to an admin</Link>
        </>
    )
    return (
        <section className="py-12 md:py-24">
            <div className="mx-auto max-w-5xl px-4 md:px-6">
                <div className="grid gap-8 md:grid-cols-5 md:gap-12">
                    <div className="md:col-span-2">
                        <Heading className="text-foreground text-3xl">{heading}</Heading>
                        <p className="text-muted-foreground mt-4 text-balance text-lg">{intro}</p>
                        <p className="text-muted-foreground mt-6 hidden md:block">{contact}</p>
                    </div>
                    <div className="md:col-span-3">
                        <Accordion type="single" collapsible>
                            {items.map((item) => (
                                <AccordionItem key={item.heading} value={item.heading}>
                                    <AccordionTrigger className="min-h-11 cursor-pointer text-base hover:no-underline">{item.heading}</AccordionTrigger>
                                    <AccordionContent><p className="text-base">{item.body}</p></AccordionContent>
                                </AccordionItem>
                            ))}
                        </Accordion>
                    </div>
                    <p className="text-muted-foreground mt-6 md:hidden">{contact}</p>
                </div>
            </div>
        </section>
    )
}
