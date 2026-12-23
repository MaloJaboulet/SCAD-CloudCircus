import './ram-loader.css';

export default function RamLoader({ size = 160, label = 'Loading' }) {
	const face = (
		<svg viewBox="0 0 40 12" shapeRendering="crispEdges" aria-hidden="true">
			<path
				d="M1 1H39V10H22V9H19V10H1Z"
				fill="var(--ram-bg, #fff)"
				stroke="currentColor"
				strokeWidth="1"
			/>
			{[4, 12, 24, 32].map((x) => (
				<g key={x}>
					<rect x={x} y="3" width="5" height="4" fill="currentColor" />
					<rect x={x + 1} y="4" width="1" height="1" fill="var(--ram-bg, #fff)" />
					<rect x={x + 3} y="5" width="1" height="1" fill="var(--ram-bg, #fff)" />
				</g>
			))}
			{[...Array.from({ length: 8 }, (_, i) => 2 + i * 2), ...Array.from({ length: 8 }, (_, i) => 24 + i * 2)].map(
				(x) => <rect key={x} x={x} y="10" width="1" height="1" fill="currentColor" />,
			)}
		</svg>
	);

	return (
		<div className="ram" style={{ '--w': `${size}px` }} role="status" aria-label={label}>
			<div className="ram-stick">{face}</div>
		</div>
	);
}
