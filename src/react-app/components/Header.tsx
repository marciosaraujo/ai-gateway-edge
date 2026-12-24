import { NavLink } from "react-router-dom";
import evals from "../data/evals.json";

export function Header() {
	return (
		<header className="site-header">
			<div className="brand-block">
				<NavLink to="/" className="brand">
					<span className="brand-mark">◇</span> AI Gateway Edge
				</NavLink>
				<span className="brand-byline">Márcio Araújo · SRE + AI</span>
			</div>
			<nav className="site-nav" aria-label="Main">
				<NavLink to="/agent">Agent</NavLink>
				{evals.runs.length > 0 && <NavLink to="/evals">Evals</NavLink>}
				<NavLink to="/playground">Playground</NavLink>
				<NavLink to="/architecture">Architecture</NavLink>
			</nav>
		</header>
	);
}
