import { useEffect, useState } from 'react';
import './ram-loader.css';

export default function RamLoader({ label = 'Loading' }) {
	const [visible, setVisible] = useState(false);

	useEffect(() => {
		const timer = setTimeout(() => setVisible(true), 500);
		return () => clearTimeout(timer);
	}, []);

	if (!visible) return null;

	return (
		<div className="ram" role="status" aria-label={label}>
			<svg className="ram-stick" width="32" height="14" viewBox="0 0 16 7" shapeRendering="crispEdges" aria-hidden="true">
				<path fill="currentColor" d="M1 0H15V1H16V6H9V5H7V6H0V1H1Z" />
				<path fill="var(--bg, #fff)" d="M1 1H15V5H1Z" />
				<g fill="currentColor">
					<rect x="2" y="2" width="3" height="2" />
					<rect x="6" y="2" width="4" height="2" />
					<rect x="11" y="2" width="3" height="2" />
					{[1, 3, 5, 10, 12, 14].map((x) => (
						<rect key={x} x={x} y="6" width="1" height="1" />
					))}
				</g>
			</svg>
		</div>
	);
}
