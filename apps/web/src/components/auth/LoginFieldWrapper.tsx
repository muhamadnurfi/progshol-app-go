import { motion, useMotionTemplate, useMotionValue } from "motion/react";
import { type MouseEvent, type ReactNode, useState } from "react";
import { cn } from "../../lib/utils";

interface LoginFieldWrapperProps {
	children: ReactNode;
	className?: string;
}

/**
 * Aceternity UI radial cursor-follow highlight wrapper adapted to Stitch's
 * light surface (#FFFFFF), slate border (#E2E8F0), and emerald glow (#10B981 / #065F46).
 */
export function LoginFieldWrapper({
	children,
	className,
}: LoginFieldWrapperProps) {
	const radius = 110;
	const [visible, setVisible] = useState(false);

	const mouseX = useMotionValue(0);
	const mouseY = useMotionValue(0);

	function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
		const { left, top } = e.currentTarget.getBoundingClientRect();
		mouseX.set(e.clientX - left);
		mouseY.set(e.clientY - top);
	}

	return (
		<motion.div
			style={{
				background: useMotionTemplate`
					radial-gradient(
						${visible ? `${radius}px` : "0px"} circle at ${mouseX}px ${mouseY}px,
						rgba(16, 185, 129, 0.55),
						transparent 80%
					)
				`,
			}}
			onMouseMove={handleMouseMove}
			onMouseEnter={() => setVisible(true)}
			onMouseLeave={() => setVisible(false)}
			className="rounded-[13px] p-px transition duration-200"
		>
			<div
				className={cn(
					"flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-[0_1px_2px_0_rgba(15,23,42,0.04)] transition-[border-color,box-shadow] duration-150 ease-out hover:border-slate-300 focus-within:border-[#065F46] focus-within:shadow-[0_0_0_3px_rgba(16,185,129,0.16),0_1px_3px_0_rgba(15,23,42,0.06)]",
					className,
				)}
			>
				{children}
			</div>
		</motion.div>
	);
}
