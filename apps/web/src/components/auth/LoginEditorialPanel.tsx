export function LoginEditorialPanel() {
	return (
		<div className="relative flex min-h-44 flex-col justify-between overflow-hidden bg-[linear-gradient(155deg,#065F46_0%,#064E3B_45%,#022C22_100%)] p-5 sm:min-h-56 sm:p-7 lg:min-h-full lg:p-8">
			{/* Museum-grade minimalist white-stone architectural sculpture over deep emerald */}
			<img
				src="/images/login-editorial-sculpture.png"
				alt="Arsitektur lengkung batu putih minimalis di atas latar zamrud"
				className="pointer-events-none absolute inset-0 size-full object-cover object-center select-none"
			/>

			{/* Bottom-up deep emerald to dark-slate editorial scrim */}
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(2,44,34,0.10)_0%,rgba(2,44,34,0.56)_46%,rgba(2,44,34,0.90)_78%,rgba(2,44,34,0.97)_100%)] lg:bg-[linear-gradient(180deg,rgba(6,95,70,0.06)_0%,rgba(2,44,34,0.34)_48%,rgba(2,44,34,0.88)_78%,rgba(2,44,34,0.96)_100%)]"
			/>

			{/* Organic curved warm-alabaster upper-left corner sweeping into deep emerald */}
			<svg
				className="pointer-events-none absolute top-0 left-0 h-18 w-54 select-none sm:h-26 sm:w-64 lg:h-30 lg:w-68"
				viewBox="0 0 260 112"
				preserveAspectRatio="none"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
				aria-hidden="true"
			>
				<path
					d="M0 0H256C214 0 186 24 156 54C122 88 74 106 0 110V0Z"
					fill="#F8FAFC"
				/>
			</svg>

			{/* Top-left corner (on light alabaster curve): Dark-emerald logo emblem + Progshol */}
			<header className="relative z-10 flex items-center gap-2.5">
				<div
					className="flex size-8 items-center justify-center rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] shadow-xs sm:size-9"
					aria-hidden="true"
				>
					<svg
						width="20"
						height="20"
						viewBox="0 0 28 28"
						fill="none"
						xmlns="http://www.w3.org/2000/svg"
						aria-hidden="true"
					>
						<path
							d="M14 2.5L24 8.25V19.75L14 25.5L4 19.75V8.25L14 2.5Z"
							stroke="#065F46"
							strokeWidth="2"
							strokeLinejoin="round"
						/>
						<path
							d="M14 8L19 11V17L14 20L9 17V11L14 8Z"
							fill="#065F46"
							fillOpacity="0.16"
							stroke="#065F46"
							strokeWidth="1.5"
							strokeLinejoin="round"
						/>
						<circle cx="14" cy="14" r="2.2" fill="#065F46" />
					</svg>
				</div>
				<span className="font-sans text-base leading-[22px] font-semibold tracking-[-0.02em] text-slate-900">
					Progshol
				</span>
			</header>

			{/* Bottom-left: Stacked 3-line editorial display typography + divider + subtitle + 3-dot indicator */}
			<div className="relative z-10 flex flex-col gap-2.5 pt-6 sm:gap-3 sm:pt-8 lg:gap-3.5 lg:pt-10">
				<h2 className="font-sans text-[22px] leading-[26px] font-bold tracking-[-0.02em] text-white sm:text-[26px] sm:leading-[32px] lg:text-[28px] lg:leading-[34px]">
					Rencana
					<br />
					Pantau
					<br />
					Amanah
				</h2>

				<div className="h-0.5 w-10 rounded-full bg-white/80" />

				<p className="max-w-xs font-sans text-[13px] leading-[18px] text-pretty text-white/90 sm:text-sm sm:leading-5">
					Masuk untuk melanjutkan tata kelola Program Amal Solih.
				</p>

				{/* Minimalist 3-dot indicator */}
				<div className="flex items-center gap-1.5 pt-0.5" aria-hidden="true">
					<span className="h-1.5 w-6 rounded-full bg-white" />
					<span className="size-1.5 rounded-full bg-white/40" />
					<span className="size-1.5 rounded-full bg-white/40" />
				</div>
			</div>
		</div>
	);
}
