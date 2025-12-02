// index.js
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();

// Lista estricta de regiones y su orden de aparición
const REGION_ORDER = [
  'kanto', 'johto', 'hoenn', 'teselia', 'kalos', 'alola', 
  'galar', 'hisui', 'paldea', 'sin_identificar',
];

let allPokemons = []; // Array que contendrá TODOS los Pokémon cargados
const pokemonsByRegion = {}; // Objeto para almacenar Pokémon agrupados por región (acceso rápido)

/**
 * Función de inicialización para cargar todos los archivos JSON de las regiones.
 * Se ejecuta una sola vez al inicio (cold start de la función serverless en Vercel).
 */
function loadPokemonData() {
  // Evitar recargar datos si la función se mantiene "caliente" en Vercel
  if (allPokemons.length > 0) return; 

  console.log('Cargando datos de Pokémon...');
  
  REGION_ORDER.forEach(region => {
    
    // Si la región es 'sin_identificar', se inicializa con un array vacío.
    if (region === 'sin_identificar') {
        pokemonsByRegion[region] = [];
        return; 
    }

    const filename = `${region}.json`;
    
    // ** Construcción de la ruta para Vercel: asume que los JSON están en /regiones/ **
    const filePath = path.join(process.cwd(), 'regiones', filename);
    
    try {
      // Leer el archivo de forma síncrona
      const data = fs.readFileSync(filePath, 'utf8');
      const regionPokemons = JSON.parse(data);
      
      // Añadir la propiedad 'region' a cada Pokémon (necesario para las búsquedas y ordenación)
      const formattedPokemons = regionPokemons.map(p => ({ 
        ...p, 
        region: region 
      }));

      // Almacenar por separado (para la ruta /region/:name)
      pokemonsByRegion[region] = formattedPokemons;
      
      // Añadir al array total (para la ruta /pokemons y la búsqueda por nombre)
      allPokemons = allPokemons.concat(formattedPokemons);
      
      console.log(`- Región cargada: ${region.toUpperCase()} (${formattedPokemons.length} Pokémon)`);

    } catch (error) {
      if (error.code === 'ENOENT') {
        // Archivo no encontrado. Inicializar la región como vacía.
        pokemonsByRegion[region] = [];
        console.log(`- ADVERTENCIA: No se encontró el archivo ${filename} en /regiones/. Región inicializada vacía.`);
      } else {
        // Error de parseo JSON u otro error de lectura.
        console.error(`ERROR al cargar el archivo ${filename}:`, error.message);
      }
    }
  });

  console.log(`Carga finalizada. Total de Pokémon cargados: ${allPokemons.length}`);
}


/**
 * Función de utilidad para normalizar el nombre:
 * 1. Convierte a minúsculas.
 * 2. Descompone caracteres acentuados.
 * 3. Elimina acentos (caracteres diacríticos).
 * 4. Elimina cualquier otro carácter que no sea letra o número (ej: espacios, guiones).
 * Esto permite búsquedas flexibles como 'charmeleon' para 'Charmeleon' o 'nidoranhembra' para 'Nidoran Hembra'.
 */
const normalizeName = (name) => 
  name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, '');


// Cargar los datos antes de inicializar las rutas y exportar la app.
loadPokemonData(); 


// ----------------------------------------------------------------------
// RUTA 1: Devolver todos los Pokémon ordenados por regiones
// GET /api/pokemons
// ----------------------------------------------------------------------
app.get('/api/pokemons', (req, res) => {
  const sortedResult = {};
  
  // Recorre la lista de orden estricto (REGION_ORDER)
  REGION_ORDER.forEach(regionKey => {
    const regionalList = pokemonsByRegion[regionKey];
    
    if (regionalList && regionalList.length > 0) {
        // Clona la lista para ordenar sin modificar el array original
        const sortedList = [...regionalList].sort((a, b) => a.id - b.id);
        sortedResult[regionKey] = sortedList;
    }
  });

  res.json({
    message: 'Lista de todos los Pokémon agrupada y ordenada por regiones.',
    // Filtra para mostrar solo las regiones que tienen Pokémon cargados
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

  // 1. Validar que la región exista en nuestra lista maestra
  if (!REGION_ORDER.includes(regionName)) {
    return res.status(404).json({ 
      error: 'Región no válida', 
      message: `Las regiones válidas son (versión normalizada): ${REGION_ORDER.join(', ')}` 
    });
  }

  // 2. Obtener los datos pre-cargados
  const filteredPokemons = pokemonsByRegion[regionName] || [];

  // 3. Manejar caso de región vacía
  if (filteredPokemons.length === 0) {
    return res.status(404).json({
      message: `No se encontraron Pokémon para la región: ${regionName.toUpperCase()} (El archivo JSON no se cargó o está vacío).`,
      data: [],
    });
  }

  // 4. Devolver resultado (ya está ordenado por ID si se cargó correctamente)
  // Nota: Si el array 'pokemonsByRegion[regionName]' se modificara después de la carga, 
  // habría que volver a ordenar aquí, pero asumimos que es estático.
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

  // Buscar en el array de todos los Pokémon (allPokemons)
  const foundPokemon = allPokemons.find(
    (p) => normalizeName(p.nombre) === searchName
  );

  // Manejar caso de no encontrado
  if (!foundPokemon) {
    return res.status(404).json({
      error: 'Pokémon no encontrado',
      message: `No se encontró un Pokémon con el nombre: ${req.params.pokemonName}`,
    });
  }

  // Devolver el Pokémon
  res.json({
    message: `Pokémon encontrado: ${foundPokemon.nombre}`,
    data: foundPokemon,
  });
});

// Exportar la instancia de Express para que Vercel la use como función serverless
module.exports = app;