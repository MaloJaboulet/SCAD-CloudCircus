const http = require('http');

const port = Number(process.env.PORT) || 8080;
const backendUrl = new URL(process.env.BACKEND_URL || 'http://localhost:3000');

const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>GPU prices</title>
  <style>
    body { font-family: sans-serif; margin: 2rem; color: #222; }
    main { max-width: 1000px; margin: 0 auto; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #ccc; padding: 0.6rem; text-align: left; }
    th { background: #f2f2f2; }
    .message { color: #666; }
  </style>
</head>
<body>
  <main>
    <h1>GPU prices</h1>
    <p id="message" class="message">Loading prices...</p>
    <table hidden>
      <thead>
        <tr>
          <th>Provider</th>
          <th>Instance type</th>
          <th>GPU RAM (GB)</th>
          <th>Price (USD/hour)</th>
          <th>Source</th>
          <th>Timestamp</th>
        </tr>
      </thead>
      <tbody id="prices"></tbody>
    </table>
  </main>
  <script>
    const message = document.getElementById('message');
    const table = document.querySelector('table');
    const prices = document.getElementById('prices');

    function addCell(row, value) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.appendChild(cell);
    }

    fetch('/pricing')
      .then((response) => {
        if (!response.ok) throw new Error('Could not load GPU prices');
        return response.json();
      })
      .then((entries) => {
        message.textContent = entries.length ? '' : 'No GPU prices available.';
        entries.forEach((entry) => {
          const row = document.createElement('tr');
          addCell(row, entry.provider);
          addCell(row, entry.instance_type);
          addCell(row, entry.gpu_ram);
          addCell(row, entry.price_usd_h);
          const source = document.createElement('td');
          const link = document.createElement('a');
          link.href = entry.source_url;
          link.textContent = 'Open source';
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          source.appendChild(link);
          row.appendChild(source);
          addCell(row, entry.timestamp);
          prices.appendChild(row);
        });
        if (entries.length) table.hidden = false;
      })
      .catch((error) => {
        message.textContent = error.message;
      });
  </script>
</body>
</html>`;

function proxyPricing(response) {
  const request = http.get(new URL('/pricing', backendUrl), (backendResponse) => {
    response.writeHead(backendResponse.statusCode || 502, {
      'Content-Type': 'application/json',
    });
    backendResponse.pipe(response);
  });

  request.on('error', () => {
    response.writeHead(502, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'Backend is unavailable' }));
  });
}

const server = http.createServer((request, response) => {
  if (request.method !== 'GET') {
    response.writeHead(405, { 'Content-Type': 'text/plain' });
    response.end('Method not allowed');
    return;
  }

  if (request.url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(page);
    return;
  }

  if (request.url === '/pricing') {
    proxyPricing(response);
    return;
  }

  response.writeHead(404, { 'Content-Type': 'text/plain' });
  response.end('Not found');
});

server.listen(port, () => {
  console.log(`Frontend is running at http://localhost:${port}`);
});