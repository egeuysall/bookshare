import Link from 'next/link'

const links = [
    { group: 'Books', items: [{ title: 'Browse books', href: '/books' }, { title: 'Give books', href: '/give' }, { title: 'Your orders', href: '/orders' }] },
    { group: 'About', items: [{ title: 'About', href: '/about' }, { title: 'How it works', href: '/how-it-works' }, { title: 'FAQ', href: '/faq' }, { title: 'Support shipping', href: '/support' }, { title: 'Sponsors', href: '/sponsors' }, { title: 'Safety', href: '/safety' }] },
    { group: 'Legal', items: [{ title: 'Privacy', href: '/privacy' }, { title: 'Terms', href: '/terms' }, { title: 'Cookies', href: '/cookies' }, { title: 'Support terms', href: '/support-terms' }, { title: 'Report', href: '/report' }] },
]

export default function Footer() {
    return (
        <footer data-print-hidden className="bg-background mt-12 border-t py-12">
            <div className="mx-auto max-w-6xl px-4 md:px-6">
                <div className="grid grid-cols-2 gap-6 sm:grid-cols-3">
                    {links.map((link, index) => (
                        <div
                            key={index}
                            className="space-y-2"
                        >
                            <span className="block font-heading font-medium">{link.group}</span>
                            {link.items.map((item, index) => (
                                <Link
                                    key={index}
                                    href={item.href}
                                    className="text-muted-foreground hover:text-primary flex min-h-11 items-center md:min-h-8"
                                >
                                    <span>{item.title}</span>
                                </Link>
                            ))}
                        </div>
                    ))}
                </div>
            </div>
        </footer>
    )
}
