import { useEffect } from "react";
import {
	BrowserRouter,
	Navigate,
	Route,
	Routes,
	useLocation,
} from "react-router-dom";
import { Header } from "./components/Header";
import { Agent } from "./pages/Agent";
import { Architecture } from "./pages/Architecture";
import { Evals } from "./pages/Evals";
import { Home } from "./pages/Home";
import { Playground } from "./pages/Playground";
import "./App.css";

function ScrollToTop() {
	const { pathname } = useLocation();
	useEffect(() => {
		window.scrollTo(0, 0);
	}, [pathname]);
	return null;
}

function App() {
	return (
		<BrowserRouter>
			<ScrollToTop />
			<Header />
			<main className="site-main">
				<Routes>
					<Route path="/" element={<Home />} />
					<Route path="/agent" element={<Agent />} />
					<Route path="/evals" element={<Evals />} />
					<Route path="/playground" element={<Playground />} />
					<Route path="/architecture" element={<Architecture />} />
					<Route path="*" element={<Navigate to="/" replace />} />
				</Routes>
			</main>
			<footer className="site-footer">
				<span>AI Gateway Edge · by Márcio Araújo</span>
				<span className="footer-links">
					<a href="https://github.com/marciosaraujo/ai-gateway-edge">
						Source code
					</a>
					<a href="https://linkedin.com/in/marciosaraujo">LinkedIn</a>
					<a href="https://marcioaraujo.net">Portfolio</a>
					<a href="mailto:marcio@marcioaraujo.net">Email</a>
				</span>
			</footer>
		</BrowserRouter>
	);
}

export default App;
