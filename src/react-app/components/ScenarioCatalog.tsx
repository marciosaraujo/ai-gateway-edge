import { useState } from "react";
import { Link } from "react-router-dom";
import { categories, levels, scenarios } from "../data/playground";

export function ScenarioCatalog() {
	const [category, setCategory] = useState("");
	const [level, setLevel] = useState("");
	const results = scenarios
		.filter(
			(s) =>
				(!category || s.category === category) &&
				(!level || s.difficulty === level),
		)
		.sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
	return (
		<section aria-label="Guided scenarios">
			<div className="lab-filters">
				<label className="field">
					Category
					<select
						value={category}
						onChange={(e) => setCategory(e.target.value)}
					>
						<option value="">All categories</option>
						{categories.map((c) => (
							<option key={c}>{c}</option>
						))}
					</select>
				</label>
				<label className="field">
					Difficulty
					<select value={level} onChange={(e) => setLevel(e.target.value)}>
						<option value="">All levels</option>
						{levels.map((l) => (
							<option key={l}>{l}</option>
						))}
					</select>
				</label>
				<span role="status">
					{results.length} {results.length === 1 ? "scenario" : "scenarios"}
				</span>
			</div>
			{!results.length && (
				<button
					onClick={() => {
						setLevel("");
						setCategory("");
					}}
				>
					Clear filters
				</button>
			)}
			<div className="lab-cards">
				{results.map((s) => (
					<Link className="lab-card" key={s.id} to={"?scenario=" + s.id}>
						<small>{s.category}</small>
						<h2>{s.title}</h2>
						<p>{s.objective}</p>
						<span>
							{s.difficulty} {s.featured && " · Recommended"}
						</span>
						<strong>Try scenario →</strong>
					</Link>
				))}
			</div>
		</section>
	);
}
