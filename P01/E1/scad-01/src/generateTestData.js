const fs = require('fs');

const folder = 'test-data';
if (!fs.existsSync(folder)) {
    fs.mkdirSync(folder);
}

// Generate JSON files of different sizes
const sizes = [
    { name: 'small', items: 100 },
    { name: 'medium', items: 1000 },
    { name: 'large', items: 5000 },
    { name: 'xlarge', items: 10000 },
];

sizes.forEach(({ name, items }) => {
    const data = {
        size: name,
        itemCount: items,
        items: Array.from({ length: items }, (_, i) => ({
            id: i,
            value: Math.random(),
            timestamp: new Date().toISOString(),
            description: `Item number ${i} with some sample text to increase payload size`
        }))
    };

    const filename = `${folder}/data-${name}.json`;
    fs.writeFileSync(filename, JSON.stringify(data));
    const sizeKb = fs.statSync(filename).size / 1024;
    console.log(`✓ Generated ${filename} (${sizeKb.toFixed(2)} KB)`);
});