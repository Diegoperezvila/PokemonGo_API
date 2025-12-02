// index.js
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();

// Lista estricta de regiones y su orden
const REGION_ORDER = [
  'kanto', 'johto', 'hoenn', 'teselia', 'kalos', 'alola', 
  'galar', 'hisui', 'paldea', 'sin_identificar',
];

let allPokemons = []; // Almacena todos los Pokémon
const pokemonsByRegion = {}; // Almacena Pokémon agrupados por región

/**
 * Función para cargar todos los archivos JSON de las regiones.
 */
function loadPokemonData() {
  // Solo cargamos los datos una vez si ya están cargados
  if (allPokemons.length > 0) return; 

  console.log('Cargando datos de Pokémon...');
  
  REGION_ORDER.forEach(region => {
    if (region === 'sin_identificar') {
      pokemonsByRegion[region] = [];
      return;
    }

    const filename = `${region}.json`;
    // Usar 'process.cwd()' es más robusto para entornos serverless como Vercel
    const filePath = path.join(process.cwd(), filename);
    
    try {
      const data = fs.readFileSync(filePath, 'utf8');
      const regionPokemons = JSON.parse(data);
      
      const formattedPokemons = regionPokemons.map(p => ({ 
        ...p, 
        region: region 
      }));

      // Almacenar por separado
      pokemonsByRegion[region] = formattedPokemons;
      
      // Añadir al array total
      allPokemons = allPokemons.concat(formattedPokemons);
      
      console.log(`- Región cargada: ${region.toUpperCase()} (${formattedPokemons.length} Pokémon)`);

    } catch (error) {
      if (error.code === 'ENOENT') {
        pokemonsByRegion[region] = [];
        console.log(`- ADVERTENCIA: No se encontró el archivo ${filename}. Región inicializada vacía.`);
      } else {
        console.error(`ERROR al cargar el archivo ${filename}:`, error.message);
      }
    }
  });

  console.log(`Carga finalizada. Total de Pokémon cargados: ${allPokemons.length}`);
}


// Función de utilidad para normalizar el nombre
const normalizeName = (name) => 
  name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, '');


// Cargar los datos. En Vercel, esto se ejecutará una vez en el "cold start".
loadPokemonData(); 


// ----------------------------------------------------------------------
// RUTA 1: Devolver todos los Pokémon ordenados por regiones
// GET /api/pokemons
// ----------------------------------------------------------------------
app.get('/api/pokemons', (req, res) => {
  const sortedResult = {};
  
  REGION_ORDER.forEach(regionKey => {
    const regionalList = pokemonsByRegion[regionKey];
    
    if (regionalList && regionalList.length > 0) {
        // Clonar para no modificar la lista original al ordenar
        const sortedList = [...regionalList].sort((a, b) => a.id - b.id);
        sortedResult[regionKey] = sortedList;
    }
  });

  res.json({
    message: 'Lista de todos los Pokémon agrupada y ordenada por regiones.',
    regions_order: REGION_ORDER.filter(r => sortedResult[r] && sortedResult[r].length > 0),
    data: sortedResult,
  });
});

// ----------------------------------------------------------------------
// RUTA 2: Devolver solo los Pokémon de una región específica
// GET /api/pokemons/region/:regionName
// ----------------------------------------------------------------------
app.get('/api/pokemons/region/:regionName', (req, res) => {
  const regionName = normalizeName(req.params.regionName);

  if (!REGION_ORDER.includes(regionName)) {
    return res.status(404).json({ 
      error: 'Región no válida', 
      message: `Las regiones válidas son (versión normalizada): ${REGION_ORDER.join(', ')}` 
    });
  }

  const filteredPokemons = pokemonsByRegion[regionName] || [];

  if (filteredPokemons.length === 0) {
    return res.status(404).json({
      message: `No se encontraron Pokémon para la región: ${regionName.toUpperCase()}`,
      data: [],
    });
  }

  filteredPokemons.sort((a, b) => a.id - b.id);

  res.json({
    message: `Pokémon encontrados en la región de ${regionName.toUpperCase()}`,
    data: filteredPokemons,
  });
});

// ----------------------------------------------------------------------
// RUTA 3: Devolver un solo Pokémon por su nombre
// GET /api/pokemons/name/:pokemonName
// ----------------------------------------------------------------------
app.get('/api/pokemons/name/:pokemonName', (req, res) => {
  const searchName = normalizeName(req.params.pokemonName);

  const foundPokemon = allPokemons.find(
    (p) => normalizeName(p.nombre) === searchName
  );

  if (!foundPokemon) {
    return res.status(404).json({
      error: 'Pokémon no encontrado',
      message: `No se encontró un Pokémon con el nombre: ${req.params.pokemonName}`,
    });
  }

  res.json({
    message: `Pokémon encontrado: ${foundPokemon.nombre}`,
    data: foundPokemon,
  });
});

// Vercel busca el módulo exportado para crear el punto de entrada de la función serverless.
module.exports = app;