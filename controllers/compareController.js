function conclusionApiResponse(apiResponse) {
    const { rivals, tldr } = apiResponse;
    return rivals.map((rivalName, idx) => {
        const points = (tldr[idx] || []).map(item => {
            return {
                title: item.ax,
                text: item.x,
                value: item.v ?? null,
                valueOther: Array.isArray(item.others) && item.others.length > 0 ? item.others[0] : null,
                unit: item.unit ?? null,
                name: item.name ?? null
            };
        });

        return {
            name: rivalName,
            advantages: points
        };
    });
}

function computeScores(data, { debug = false } = {}) {
    const rivals = Array.isArray(data.rivals) ? data.rivals : [];
    const scores = Array(rivals.length).fill(0);
    const counts = Array(rivals.length).fill(0);

    for (const group of Array.isArray(data.propGroups) ? data.propGroups : []) {
        for (const reason of Array.isArray(group.reasons) ? group.reasons : []) {
            if (!Array.isArray(reason.values) || reason.values.length !== rivals.length) continue;

            let { min, max, avg, smaller_better, weights } = reason;

            // convertir min/max/avg en nombres et vérifier qu'ils sont finis
            min = Number(min);
            max = Number(max);
            avg = Number(avg);
            if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(avg)) {
                if (debug) console.log("skip reason (bad min/max/avg)", reason);
                continue;
            }

            // calcul des dénominateurs
            const denomAvg = avg - min;
            const denomRange = max - min;

            // si les deux denom sont quasi zéro, on ne peut pas normaliser => skip
            if (Math.abs(denomAvg) < 1e-12 && Math.abs(denomRange) < 1e-12) {
                if (debug) console.log("skip reason (denominators zero)", reason);
                continue;
            }

            // Pour chaque valeur
            reason.values.forEach((val, idx) => {
                let numericVal = null;

                // 1) nombre direct
                if (typeof val === "number") {
                    numericVal = val;
                }
                // 2) tableau type ["waterproof"] ou ["5"]
                else if (Array.isArray(val) && val.length > 0) {
                    const first = val[0];
                    if (typeof first === "string" && weights && weights[first] !== undefined) {
                        numericVal = Number(weights[first]);
                    } else if (!isNaN(parseFloat(first))) {
                        numericVal = parseFloat(first);
                    }
                }
                // 3) string direct "waterproof" ou "5"
                else if (typeof val === "string") {
                    if (weights && weights[val] !== undefined) {
                        numericVal = Number(weights[val]);
                    } else if (!isNaN(parseFloat(val))) {
                        numericVal = parseFloat(val);
                    }
                }

                // skip si numericVal n'est pas un nombre fini
                if (!Number.isFinite(numericVal)) {
                    if (debug) console.log("skip value (not finite)", val, "=>", numericVal);
                    return;
                }

                // Choisir la normalisation : si denomAvg utilisable on l'utilise,
                // sinon on retombe sur denomRange (max-min).
                let score;
                if (Math.abs(denomAvg) >= 1e-12) {
                    // logique originale (avec avg)
                    if (smaller_better) {
                        score = ((avg - numericVal) / denomAvg) * 100;
                    } else {
                        score = ((numericVal - min) / denomAvg) * 100;
                    }
                } else {
                    // fallback sur (max-min)
                    if (Math.abs(denomRange) < 1e-12) {
                        // on a déjà filtré ce cas, mais prudence
                        return;
                    }
                    if (smaller_better) {
                        // si plus petit = mieux, on inverse par rapport à max
                        score = ((max - numericVal) / denomRange) * 100;
                    } else {
                        score = ((numericVal - min) / denomRange) * 100;
                    }
                }

                // clamp et sécurité
                if (!Number.isFinite(score)) {
                    if (debug) console.log("computed score is not finite", score);
                    return;
                }
                score = Math.max(0, Math.min(100, score));

                scores[idx] += score;
                counts[idx] += 1;

                if (debug) {
                    console.log({ idx, numericVal, min, max, avg, denomAvg, denomRange, score, scores: [...scores] });
                }
            });
        }
    }

    const finalScores = scores.map((s, i) => (counts[i] > 0 ? s / counts[i] : 0));
    const maxScore = finalScores.length ? Math.max(...finalScores) : 0;
    const winnerIndex = finalScores.indexOf(maxScore);

    return {
        rivals: rivals.map((r, i) => ({
            name: r,
            score: Math.round(finalScores[i]),
        })),
        winner: rivals[winnerIndex],
    };
}


function simplfyData(data) {
    const rivals = data.rivals;

    return data.propGroups.map(group => ({
        name: group.label,
        icon: group.icon,
        reasons: group.reasons.map(reason => {
            // valeurs sous forme tableau {name, val}
            let valuesList = [];
            if (Array.isArray(reason.values) && reason.values.length === rivals.length) {
                valuesList = rivals.map((r, idx) => ({
                    name: r,
                    val: reason.values[idx]
                }));
            }

            return {
                name: reason.name,
                label: reason.label,
                icon: reason.icon,
                unit: reason.unit,
                type: reason.kind,
                smaller_better: reason.smaller_better,
                description: reason.x,
                values: valuesList,
                min: reason.min,
                max: reason.max,
                median: reason.median,
                mean: reason.avg
            };
        })
    }));
}

exports.searchProducts = async (req, res, next) => {
    try {
        const category = req.query.category || 'smartphones';
        const url = `https://versus.com/api/search/?q=${req.params.query}&lang=en&category=${category}`;

        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Erreur API: ${response.statusText}`);
        }
        const data = await response.json();

        const results = data || [];

        let finalList = results.flatMap(item => {
            if (item.cat === category) {
                return [
                    {
                        name: item.name,
                        name_url: item.name_url,
                        image_url: `https://images.versus.io/objects${item.image}`
                    },

                    // lahna te9der t5ayar tzid el suggestion lou5rine li zaydin wala nn kima t7ab nahi el commentaire

                    // ...(item.suggestions || []).map(s => ({
                    //   name: s.name,
                    //   name_url: s.name_url,
                    //   image: `https://images.versus.io/objects${s.image}`
                    // }))
                ];
            }
            return [];
        });

        finalList = finalList.filter(
            (v, i, a) => a.findIndex(t => t.name_url === v.name_url) === i
        );

        const limit = req.query.limit;
        if (limit !== undefined) {
            const parsed = parseInt(limit, 10);

            if (!isNaN(parsed) && parsed > 0) {
                finalList = finalList.slice(0, parsed);
            }
        }

        res.json(finalList);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: err.message });
    }
};

exports.compareProducts = async (req, res, next) => {
    try {
        const { product1, product2 } = req.params;
        const ts = Date.now();
        const url = `https://versus.com/api/store/eu1p/en/${product1}-vs-${product2}?ts=${ts}&userId=&geo=DZ&type=json`

        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Erreur API: ${response.statusText}`);
        }
        const data = await response.json();

        res.json({ scores: computeScores(data["comparison"]), propGroups: simplfyData(data["comparison"]), concultions: conclusionApiResponse(data["comparison"]) });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
}