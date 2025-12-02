// index.js
const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();

// Lista estricta de regiones y su orden de aparición
const REGION_ORDER = [
  'kanto', 'johto', 'hoenn', 'teselia', 'kalos', 'alola', 
  'galar', 'hisui', 'paldea', 'sin_identificar',
];

let allPokemons = []; // Array que contendrá TODOS los Pokémon cargados
const pokemonsByRegion = {}; // Objeto para almacenar Pokémon agrupados por región

// Función de inicialización para cargar todos los archivos JSON de las regiones.
function loadPokemonData() {
  if (allPokemons.length > 0) return; 

  console.log('Cargando datos de Pokémon...');
  
  REGION_ORDER.forEach(region => {
    const filename = `${region}.json`;
    
    const filePath = path.join(process.cwd(), 'regiones', filename);
    
    try {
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

const normalizeName = (name) => 
  name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, '');


loadPokemonData(); 

app.use(cors());

// RUTA 1: Devolver todos los Pokémon ordenados por regiones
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

  res.json(sortedResult);
});


// RUTA 2: Devolver solo los Pokémon de una región específica

app.get('/api/pokemons/region/:regionName', (req, res) => {
  const regionName = normalizeName(req.params.regionName);

  // Validar que la región exista en nuestra lista maestra
  if (!REGION_ORDER.includes(regionName)) {
    return res.status(404).json({ 
      error: 'Región no válida', 
      message: `Las regiones válidas son (versión normalizada): ${REGION_ORDER.join(', ')}` 
    });
  }

  // Obtener los datos pre-cargados
  const filteredPokemons = pokemonsByRegion[regionName] || [];

  // Manejar caso de región vacía
  if (filteredPokemons.length === 0) {
    return res.status(404).json({
      message: `No se encontraron Pokémon para la región: ${regionName.toUpperCase()} (El archivo JSON no se cargó o está vacío).`,
      data: [],
    });
  }

  res.json(filteredPokemons);
});


// RUTA 3: Devolver un solo Pokémon por su nombre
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
  res.json(foundPokemon);
});

module.exports = app;