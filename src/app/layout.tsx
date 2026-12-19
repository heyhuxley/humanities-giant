import type {Metadata, Viewport} from "next";
import {Bricolage_Grotesque, Figtree} from "next/font/google";
import "./globals.css";

const bricolageGrotesque = Bricolage_Grotesque({
	variable: "--font-bricolage",
	subsets: ["latin"],
	display: "swap",
	fallback: ["Arial", "Helvetica", "sans-serif"],
});

const figtree = Figtree({
	variable: "--font-figtree",
	subsets: ["latin"],
	display: "swap",
	fallback: ["Arial", "Helvetica", "sans-serif"],
});

export const metadata: Metadata = {
	title: "Who Wants to Be a Humanities Giant",
	description: "Join a live humanities quiz or sign in to host a session.",
	icons: {
		icon: "/favicon.png",
	}
};

// Browser theme metadata cannot resolve the ink CSS token.
export const viewport: Viewport = {
	themeColor: "var(--color-ink)",
};

export default function RootLayout({children}: LayoutProps<"/">) {
	return (
		<html
			lang="en"
			className={`${bricolageGrotesque.variable} ${figtree.variable} h-full antialiased`}
		>
		<body className="min-h-full flex flex-col font-body">
		<a
			href="#main"
			className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-sm focus:bg-ember focus:px-4 focus:py-3 focus:font-semibold focus:text-ink focus:outline-none focus:ring-2 focus:ring-bone"
		>
			Skip to main content
		</a>
		{children}
		</body>
		</html>
	);
}
