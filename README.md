# Graph Algorithm Visualizer

Standalone React/Vite app that uses the published `nodes-connector` package to visualize graph algorithms.

## Run

```bash
npm install
npm run dev
```

Open:

```txt
http://127.0.0.1:5174
```

## Algorithms

- Breadth-first search
- Depth-first search
- Dijkstra shortest path
- Bellman-Ford
- A* shortest path
- Floyd-Warshall

The graph board is rendered with `nodes-connector/react`.

## Deploy To GitHub Pages

This project includes a GitHub Actions workflow at `.github/workflows/deploy-pages.yml`.

1. Create an empty GitHub repository.
2. Initialize and push this local project:

```bash
git init -b main
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

3. In GitHub, open the repository settings:

```txt
Settings -> Pages -> Build and deployment -> Source -> GitHub Actions
```

4. Push to `main` again or run the workflow manually from:

```txt
Actions -> Deploy to GitHub Pages -> Run workflow
```

The deployed URL will appear in the workflow summary. For a normal project repository, Vite automatically uses `/<repo-name>/` as the base path during the GitHub Actions build.
