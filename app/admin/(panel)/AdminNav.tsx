"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import Icon from "@/components/Icon";

type Item = { href: string; label: string; icon: string };

export default function AdminNav({ isOwner, finance, inventory }: { isOwner: boolean; finance: boolean; inventory: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  const groups: { title: string; items: Item[] }[] = [
    { title: "", items: [{ href: "/admin", label: "Dashboard", icon: "grid" }] },
    {
      title: "Work",
      items: [
        { href: "/admin/orders", label: "Orders & Jobs", icon: "box" },
        { href: "/admin/enquiries", label: "Enquiries", icon: "inbox" },
      ],
    },
    {
      title: "Money",
      items: [
        ...(finance ? [{ href: "/admin/finance", label: "Finance", icon: "wallet" }] : []),
        ...(finance ? [{ href: "/admin/mpesa", label: "M-Pesa", icon: "phone" }] : []),
        ...(inventory ? [{ href: "/admin/inventory", label: "Inventory", icon: "boxes" }] : []),
      ],
    },
    ...(isOwner
      ? [
          {
            title: "Settings",
            items: [
              { href: "/admin/store", label: "Online Store", icon: "tag" },
              { href: "/admin/users", label: "Staff accounts", icon: "users" },
            ],
          },
        ]
      : []),
  ];
  const active = (href: string) => (href === "/admin" ? path === href : path.startsWith(href));
  const current = groups.flatMap((g) => g.items).find((i) => active(i.href));

  return (
    <>
      <button type="button" className="nav-toggle" aria-expanded={open} aria-controls="admin-nav" onClick={() => setOpen(!open)}>
        <Icon name={open ? "close" : "menu"} size={20} />
        <span>{current?.label ?? "Menu"}</span>
      </button>
      <nav id="admin-nav" className={open ? "open" : ""}>
        {groups.map((g) => (
          <div key={g.title || "main"} className="nav-group">
            {g.title && <span className="nav-title">{g.title}</span>}
            {g.items.map((i) => (
              <Link key={i.href} href={i.href} aria-current={active(i.href) ? "page" : undefined} onClick={() => setOpen(false)}>
                <Icon name={i.icon} size={18} />
                {i.label}
              </Link>
            ))}
          </div>
        ))}
        <a href="/" target="_blank" className="nav-site">
          <Icon name="external" size={18} />
          View website
        </a>
      </nav>
    </>
  );
}
