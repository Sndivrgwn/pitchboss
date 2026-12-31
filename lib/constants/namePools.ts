/**
 * Data-driven Name Pools, Diaspora Nationality Maps, and Non-League Global Regen Weights.
 *
 * Used by the Hybrid Name Generator in `lib/engine/managementEngine.ts`:
 * 1) Dynamic pool built from real (non-regen) players in the loaded database
 * 2) Curated static country pool (`STATIC_COUNTRY_NAME_POOLS`)
 * 3) Curated regional zone pool (`REGIONAL_ZONE_NAME_POOLS`)
 */

export interface NamePool {
  first: string[];
  last: string[];
  /** When true (e.g. Korea), formatted as `${last} ${first}` */
  surnameFirst?: boolean;
}

/**
 * Multi-word surname prefixes preserved when parsing real player names from the database
 * (e.g. "Virgil van Dijk" -> first: "Virgil", last: "van Dijk"; "Bas de Jong" -> "Bas", "de Jong").
 */
export const SURNAME_PARTICLES = new Set<string>([
  'van',
  'von',
  'de',
  'del',
  'della',
  'der',
  'den',
  'ter',
  'ten',
  'da',
  'dos',
  'das',
  'di',
  'du',
  'la',
  'le',
  'el',
  'al',
  'ben',
  'bin',
  'binti',
  'st',
  'st.',
  'san',
  'santa',
]);

export const STATIC_COUNTRY_NAME_POOLS: Record<string, NamePool> = {
  // ==================== UEFA WEST ====================
  ENG: {
    first: [
      'Harry', 'Jack', 'Oliver', 'George', 'Noah', 'Charlie', 'Alfie', 'Callum',
      'Jude', 'Declan', 'Mason', 'Marcus', 'Cole', 'Bukayo', 'Phil', 'Luke',
      'Ben', 'Sam', 'Tom', 'Harvey', 'Lewis', 'Reece', 'Connor', 'Morgan',
      'Ethan', 'Liam', 'Owen', 'Kieran', 'Jordan', 'Aaron', 'Ellis', 'Finley',
    ],
    last: [
      'Smith', 'Jones', 'Taylor', 'Brown', 'Williams', 'Wilson', 'Davies', 'Evans',
      'Thomas', 'Roberts', 'Walker', 'Wright', 'Thompson', 'White', 'Hughes', 'Edwards',
      'Green', 'Hall', 'Wood', 'Harris', 'Clarke', 'Cooper', 'Ward', 'Turner',
      'Bennett', 'Palmer', 'Bellingham', 'Shaw', 'Brooks', 'Fletcher', 'Harrison', 'Foster',
    ],
  },
  SCO: {
    first: [
      'Callum', 'Fraser', 'Liam', 'Lewis', 'Ross', 'Scott', 'Andrew', 'Kieran',
      'Stuart', 'Ryan', 'Craig', 'Ewan', 'Cameron', 'Rory', 'Aiden', 'Finn',
    ],
    last: [
      'Robertson', 'McGinn', 'McTominay', 'Tierney', 'Ferguson', 'Campbell', 'Stewart',
      'Murray', 'MacLeod', 'Fraser', 'Reid', 'Armstrong', 'Christie', 'Hendry', 'Paterson', 'Gilmour',
    ],
  },
  WAL: {
    first: [
      'Gareth', 'Aaron', 'Ben', 'Harry', 'Daniel', 'Joe', 'Connor', 'Ethan',
      'Brennan', 'Neco', 'Rhys', 'Dylan', 'Owen', 'Morgan', 'Iwan', 'Tom',
    ],
    last: [
      'Davies', 'Evans', 'Williams', 'Jones', 'Thomas', 'Roberts', 'Hughes', 'Morgan',
      'Rees', 'Griffiths', 'James', 'Wilson', 'Ramsey', 'Rodon', 'Ampadu', 'Brooks',
    ],
  },
  NIR: {
    first: [
      'Jonny', 'Steven', 'Conor', 'Paddy', 'Jamal', 'Shea', 'Trai', 'Callum',
      'Niall', 'Shane', 'Gavin', 'Ciaran', 'Rory', 'Darragh', 'Luke', 'Eoin',
    ],
    last: [
      'Evans', 'Davis', 'Bradley', 'McNair', 'Charles', 'Hume', 'Magennis', 'Cathcart',
      'Dallas', 'Saville', 'Lavery', 'Boyd', 'McCann', 'Smyth', 'Thompson', 'Kelly',
    ],
  },
  IRL: {
    first: [
      'Seamus', 'Evan', 'Nathan', 'Caoimhin', 'Jason', 'Adam', 'Troy', 'Dara',
      'Liam', 'Cian', 'Ronan', 'Sean', 'Finn', 'Jack', 'Conor', 'Eoghan',
    ],
    last: [
      'Collins', 'Ferguson', 'Coleman', 'Kelleher', 'Knight', 'O’Shea', 'Parrott', 'Doherty',
      'Cullen', 'O’Brien', 'Murphy', 'Kelly', 'Walsh', 'Byrne', 'Ryan', 'Doyle',
    ],
  },
  FRA: {
    first: [
      'Kylian', 'Antoine', 'Hugo', 'Lucas', 'Théo', 'Jules', 'Aurélien', 'Eduardo',
      'Mathis', 'Enzo', 'Léo', 'Clément', 'Romain', 'Julien', 'Maxime', 'Baptiste',
      'Adrien', 'Florian', 'Matteo', 'Nolan', 'Sacha', 'Valentin', 'Axel', 'Yanis',
    ],
    last: [
      'Moreau', 'Laurent', 'Lefèvre', 'Mercier', 'Blanc', 'Garnier', 'Chevalier', 'François',
      'Dupont', 'Lambert', 'Bonnet', 'Rousseau', 'Vincent', 'Muller', 'Fournier', 'Girard',
      'Andre', 'Leroy', 'Simon', 'Michel', 'Fontaine', 'Roux', 'Gauthier', 'Perrin',
    ],
  },
  NED: {
    first: [
      'Daan', 'Sem', 'Lucas', 'Bram', 'Stijn', 'Timo', 'Sander', 'Jeroen',
      'Willem', 'Pieter', 'Frenkie', 'Matthijs', 'Cody', 'Tijjani', 'Xavi', 'Jurriën',
      'Koen', 'Lars', 'Ruben', 'Sven', 'Milan', 'Thijs', 'Niels', 'Rick',
    ],
    last: [
      'de Jong', 'van Dijk', 'de Vries', 'Bakker', 'Jansen', 'Visser', 'Smit', 'Meijer',
      'de Boer', 'Mulder', 'de Groot', 'Bos', 'Vos', 'Peters', 'Hendriks', 'van Leeuwen',
      'Dekker', 'Brouwer', 'de Wit', 'van den Berg', 'van der Meer', 'Koster', 'Vermeer', 'Koopmeiners',
    ],
  },
  BEL: {
    first: [
      'Kevin', 'Thibaut', 'Youri', 'Leandro', 'Arthur', 'Charles', 'Loïs', 'Jérémy',
      'Matteo', 'Noah', 'Lucas', 'Maxim', 'Senne', 'Wout', 'Kobe', 'Dries',
    ],
    last: [
      'De Bruyne', 'Tielemans', 'Vermeeren', 'De Ketelaere', 'Peeters', 'Janssens', 'Maes',
      'Jacobs', 'Mertens', 'Willems', 'Claes', 'Goossens', 'Wouters', 'De Smet', 'Hermans', 'Bogaert',
    ],
  },

  // ==================== UEFA SOUTH ====================
  ESP: {
    first: [
      'Álvaro', 'Sergio', 'Javier', 'Pablo', 'Carlos', 'Diego', 'Raúl', 'Iker',
      'Hugo', 'Martín', 'Mateo', 'Daniel', 'Alejandro', 'Adrián', 'Marcos', 'Nicolás',
      'Unai', 'Oihan', 'Mikel', 'Pau', 'Ferran', 'Gavi', 'Lamine', 'Aitor',
    ],
    last: [
      'García', 'Martínez', 'López', 'Sánchez', 'González', 'Rodríguez', 'Fernández', 'Pérez',
      'Navarro', 'Domínguez', 'Vázquez', 'Serrano', 'Ortega', 'Morales', 'Ruiz', 'Torres',
      'Jiménez', 'Moreno', 'Álvarez', 'Romero', 'Alonso', 'Gutiérrez', 'Molina', 'Delgado',
    ],
  },
  ITA: {
    first: [
      'Marco', 'Lorenzo', 'Matteo', 'Alessandro', 'Davide', 'Federico', 'Nicolò', 'Francesco',
      'Andrea', 'Luca', 'Simone', 'Filippo', 'Riccardo', 'Gabriele', 'Tommaso', 'Edoardo',
      'Giacomo', 'Stefano', 'Leonardo', 'Mattia', 'Pietro', 'Samuele', 'Christian', 'Alessio',
    ],
    last: [
      'Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci',
      'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa',
      'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro', 'Mariani',
    ],
  },
  POR: {
    first: [
      'Bruno', 'Bernardo', 'Diogo', 'Tiago', 'João', 'Pedro', 'Gonçalo', 'Rafael',
      'Rúben', 'Nuno', 'Vítor', 'Henrique', 'Afonso', 'Duarte', 'Martim', 'Rodrigo',
      'Tomás', 'Francisco', 'Miguel', 'André', 'Fábio', 'Renato', 'Guilherme', 'Simão',
    ],
    last: [
      'Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins',
      'Jesus', 'Sousa', 'Fernandes', 'Gonçalves', 'Gomes', 'Lopes', 'Marques', 'Alves',
      'Almeida', 'Ribeiro', 'Pinto', 'Carvalho', 'Teixeira', 'Moreira', 'Mendes', 'Nunes',
    ],
  },
  CRO: {
    first: [
      'Luka', 'Mateo', 'Marcelo', 'Joško', 'Ivan', 'Dominik', 'Lovro', 'Borna',
      'Ante', 'Filip', 'Marko', 'Petar', 'Nikola', 'Bruno', 'Martin', 'Karlo',
    ],
    last: [
      'Modrić', 'Kovačić', 'Brozović', 'Gvardiol', 'Perišić', 'Livaković', 'Kramarić', 'Pašalić',
      'Vlašić', 'Horvat', 'Kovačević', 'Babić', 'Marić', 'Novak', 'Jurić', 'Knežević',
    ],
  },
  SRB: {
    first: [
      'Dušan', 'Aleksandar', 'Sergej', 'Nikola', 'Strahinja', 'Luka', 'Filip', 'Nemanja',
      'Marko', 'Stefan', 'Miloš', 'Andrija', 'Uroš', 'Ivan', 'Veljko', 'Saša',
    ],
    last: [
      'Vlahović', 'Mitrović', 'Tadić', 'Milenković', 'Pavlović', 'Jović', 'Kostić', 'Gudelj',
      'Petrović', 'Jovanović', 'Nikolić', 'Marković', 'Đorđević', 'Stojanović', 'Ilić', 'Stanković',
    ],
  },
  TUR: {
    first: [
      'Arda', 'Kerem', 'Hakan', 'Ferdi', 'Orkun', 'Barış', 'Kenan', 'Yusuf',
      'Emre', 'Mert', 'Cengiz', 'İsmail', 'Kaan', 'Samet', 'Uğurcan', 'Altay',
    ],
    last: [
      'Yılmaz', 'Kaya', 'Demir', 'Çelik', 'Şahin', 'Yıldız', 'Yıldırım', 'Öztürk',
      'Aydın', 'Özdemir', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Koç',
    ],
  },
  GRE: {
    first: [
      'Kostas', 'Vangelis', 'Tasos', 'Fotis', 'Christos', 'Dimitris', 'Giorgos', 'Nikos',
      'Petros', 'Giannis', 'Pantelis', 'Manolis', 'Konstantinos', 'Alexandros', 'Stefanos', 'Andreas',
    ],
    last: [
      'Papadopoulos', 'Vlahos', 'Georgiou', 'Nikolaidis', 'Pavlidis', 'Tsimikas', 'Mavropanos', 'Ioannidis',
      'Bakasetas', 'Tzolis', 'Koulierakis', 'Rota', 'Siopis', 'Pelkas', 'Kourbelis', 'Oikonomou',
    ],
  },

  // ==================== UEFA CENTRAL ====================
  GER: {
    first: [
      'Lukas', 'Florian', 'Jamal', 'Kai', 'Joshua', 'Leon', 'Julian', 'Nico',
      'Maximilian', 'Felix', 'Jonas', 'Tim', 'Paul', 'Finn', 'Niklas', 'Robin',
      'Stefan', 'Tobias', 'Markus', 'Matthias', 'Philipp', 'Moritz', 'Jan', 'Lennart',
    ],
    last: [
      'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker',
      'Schulz', 'Hoffmann', 'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf',
      'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hofmann', 'Hartmann',
    ],
  },
  AUT: {
    first: [
      'Marcel', 'Konrad', 'Christoph', 'Florian', 'Michael', 'Patrick', 'Stefan', 'Philipp',
      'Lukas', 'Maximilian', 'Alexander', 'Tobias', 'David', 'Nicolas', 'Matthias', 'Jakob',
    ],
    last: [
      'Gruber', 'Huber', 'Bauer', 'Wagner', 'Müller', 'Pichler', 'Steiner', 'Moser',
      'Mayer', 'Hofer', 'Leitner', 'Berger', 'Fuchs', 'Eder', 'Fischer', 'Schmid',
    ],
  },
  SUI: {
    first: [
      'Granit', 'Manuel', 'Yann', 'Nico', 'Fabian', 'Remo', 'Ruben', 'Noah',
      'Lukas', 'Luca', 'Matteo', 'Cedric', 'Silvan', 'Leon', 'Ardon', 'Filip',
    ],
    last: [
      'Müller', 'Meier', 'Schmid', 'Keller', 'Weber', 'Huber', 'Schneider', 'Meyer',
      'Steiner', 'Fischer', 'Gerber', 'Brunner', 'Baumann', 'Frei', 'Zimmermann', 'Moser',
    ],
  },
  POL: {
    first: [
      'Robert', 'Piotr', 'Jakub', 'Kacper', 'Szymon', 'Mateusz', 'Michał', 'Kamil',
      'Dawid', 'Bartosz', 'Karol', 'Jan', 'Sebastian', 'Przemysław', 'Paweł', 'Tomasz',
    ],
    last: [
      'Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kowalczyk', 'Kamiński', 'Lewandowski', 'Zieliński',
      'Szymański', 'Woźniak', 'Dąbrowski', 'Kozłowski', 'Jankowski', 'Mazur', 'Kwiatkowski', 'Krawczyk',
    ],
  },
  CZE: {
    first: [
      'Tomáš', 'Patrik', 'Adam', 'Lukáš', 'Jakub', 'Jan', 'Matěj', 'Ondřej',
      'Václav', 'David', 'Michal', 'Filip', 'Martin', 'Ladislav', 'Pavel', 'Vladimír',
    ],
    last: [
      'Novák', 'Svoboda', 'Novotný', 'Dvořák', 'Černý', 'Procházka', 'Kučera', 'Veselý',
      'Horák', 'Němec', 'Marek', 'Pospíšil', 'Pokorný', 'Hájek', 'Král', 'Jelínek',
    ],
  },
  HUN: {
    first: [
      'Dominik', 'Roland', 'Milos', 'Barnabás', 'András', 'Ádám', 'Péter', 'Dénes',
      'Bence', 'Máté', 'Levente', 'Balázs', 'Zsolt', 'Krisztián', 'Gergő', 'Tamás',
    ],
    last: [
      'Nagy', 'Kovács', 'Tóth', 'Szabó', 'Horváth', 'Varga', 'Kiss', 'Molnár',
      'Németh', 'Farkas', 'Balogh', 'Papp', 'Lakatos', 'Takács', 'Juhász', 'Mészáros',
    ],
  },

  // ==================== UEFA NORTH ====================
  SWE: {
    first: [
      'Alexander', 'Viktor', 'Dejan', 'Emil', 'Lucas', 'Hugo', 'Isak', 'Filip',
      'Oscar', 'Elias', 'William', 'Liam', 'Albin', 'Jesper', 'Mattias', 'Carl',
    ],
    last: [
      'Andersson', 'Johansson', 'Karlsson', 'Nilsson', 'Eriksson', 'Larsson', 'Olsson', 'Persson',
      'Svensson', 'Gustafsson', 'Pettersson', 'Jonsson', 'Jansson', 'Hansson', 'Lindberg', 'Forsberg',
    ],
  },
  NOR: {
    first: [
      'Erling', 'Martin', 'Alexander', 'Sander', 'Oscar', 'Kristoffer', 'Julian', 'Morten',
      'Jakob', 'Emil', 'Noah', 'Oliver', 'Filip', 'Henrik', 'Tobias', 'Magnus',
    ],
    last: [
      'Hansen', 'Johansen', 'Olsen', 'Larsen', 'Andersen', 'Pedersen', 'Nilsen', 'Kristiansen',
      'Jensen', 'Karlsen', 'Johnsen', 'Pettersen', 'Eriksen', 'Berg', 'Haugen', 'Solberg',
    ],
  },
  DEN: {
    first: [
      'Rasmus', 'Christian', 'Mikkel', 'Kasper', 'Andreas', 'Joachim', 'Pierre', 'Jonas',
      'Morten', 'Victor', 'Emil', 'Mads', 'Oliver', 'Frederik', 'Lukas', 'Magnus',
    ],
    last: [
      'Nielsen', 'Jensen', 'Hansen', 'Pedersen', 'Andersen', 'Christensen', 'Larsen', 'Sørensen',
      'Rasmussen', 'Jørgensen', 'Petersen', 'Madsen', 'Kristensen', 'Olsen', 'Thomsen', 'Møller',
    ],
  },
  FIN: {
    first: [
      'Teemu', 'Joel', 'Lukas', 'Glen', 'Oliver', 'Rasmus', 'Robin', 'Kaan',
      'Leo', 'Eetu', 'Onni', 'Mikko', 'Joona', 'Arttu', 'Santeri', 'Niilo',
    ],
    last: [
      'Korhonen', 'Virtanen', 'Mäkinen', 'Nieminen', 'Mäkelä', 'Hämäläinen', 'Laine', 'Heikkinen',
      'Koskinen', 'Järvinen', 'Lehtonen', 'Lehtinen', 'Saarinen', 'Salminen', 'Heinonen', 'Niemi',
    ],
  },

  // ==================== UEFA EAST ====================
  UKR: {
    first: [
      'Oleksandr', 'Mykhailo', 'Artem', 'Viktor', 'Heorhiy', 'Illya', 'Vitaliy', 'Anatoliy',
      'Roman', 'Andriy', 'Taras', 'Dmytro', 'Maksym', 'Bohdan', 'Yehor', 'Nazar',
    ],
    last: [
      'Melnyk', 'Shevchenko', 'Kovalenko', 'Bondarenko', 'Boyko', 'Tkachenko', 'Kravchenko', 'Kovalchuk',
      'Koval', 'Oliynyk', 'Shevchuk', 'Polishchuk', 'Savchenko', 'Bondar', 'Marchenko', 'Rudenko',
    ],
  },
  RUS: {
    first: [
      'Aleksandr', 'Aleksei', 'Dmitri', 'Ivan', 'Maksim', 'Arsen', 'Matvei', 'Daniil',
      'Sergei', 'Anton', 'Kirill', 'Nikita', 'Roman', 'Egor', 'Ilya', 'Andrei',
    ],
    last: [
      'Smirnov', 'Ivanov', 'Kuznetsov', 'Sokolov', 'Popov', 'Lebedev', 'Kozlov', 'Novikov',
      'Morozov', 'Petrov', 'Volkov', 'Solovyov', 'Vasilyev', 'Zaytsev', 'Pavlov', 'Semyonov',
    ],
  },
  ROU: {
    first: [
      'Radu', 'Nicolae', 'Dennis', 'Valentin', 'Răzvan', 'Ianis', 'Andrei', 'Marius',
      'Denis', 'Alexandru', 'Florin', 'Mihai', 'Vlad', 'Ștefan', 'Cristian', 'Bogdan',
    ],
    last: [
      'Popa', 'Popescu', 'Radu', 'Dumitru', 'Stan', 'Stoica', 'Gheorghe', 'Matei',
      'Ciobanu', 'Ionescu', 'Rusu', 'Marin', 'Tudor', 'Dobre', 'Barbu', 'Nistor',
    ],
  },

  // ==================== CONMEBOL (NON-LEAGUE GLOBAL) ====================
  BRA: {
    first: [
      'Gabriel', 'Lucas', 'Matheus', 'Rafael', 'Vinícius', 'Rodrigo', 'Bruno', 'João',
      'Pedro', 'Felipe', 'Gustavo', 'Thiago', 'Leonardo', 'Caio', 'Igor', 'Vitor',
      'Endrick', 'Estêvão', 'Danilo', 'Murillo', 'Andrey', 'Marcos', 'Eduardo', 'Henrique',
    ],
    last: [
      'Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira',
      'Lima', 'Gomes', 'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Almeida', 'Lopes',
      'Soares', 'Fernandes', 'Vieira', 'Barbosa', 'Rocha', 'Dias', 'Nascimento', 'Moreira',
    ],
  },
  ARG: {
    first: [
      'Julián', 'Lautaro', 'Enzo', 'Alexis', 'Nahuel', 'Cristian', 'Lisandro', 'Thiago',
      'Valentín', 'Franco', 'Mateo', 'Nicolás', 'Facundo', 'Santiago', 'Agustín', 'Matías',
      'Tomás', 'Lucas', 'Joaquín', 'Gonzalo', 'Ezequiel', 'Rodrigo', 'Federico', 'Ignacio',
    ],
    last: [
      'González', 'Rodríguez', 'Gómez', 'Fernández', 'López', 'Díaz', 'Martínez', 'Pérez',
      'Romero', 'Sánchez', 'Álvarez', 'Torres', 'Ruiz', 'Ramírez', 'Flores', 'Acosta',
      'Benítez', 'Medina', 'Suárez', 'Herrera', 'Aguirre', 'Pereyra', 'Gutiérrez', 'Giménez',
    ],
  },
  URU: {
    first: [
      'Federico', 'Darwin', 'Ronald', 'Manuel', 'Rodrigo', 'Facundo', 'Nahitan', 'Nicolás',
      'Matías', 'Agustín', 'Santiago', 'Lucas', 'Maximiliano', 'Sebastián', 'Diego', 'Bruno',
    ],
    last: [
      'Valverde', 'Núñez', 'Araújo', 'Ugarte', 'Bentancur', 'Pellistri', 'Rodríguez', 'González',
      'Martínez', 'Fernández', 'Pérez', 'Silva', 'Pereira', 'Suárez', 'Olivera', 'Giménez',
    ],
  },
  COL: {
    first: [
      'Luis', 'James', 'Jhon', 'Daniel', 'Richard', 'Jefferson', 'Yaser', 'Camilo',
      'Carlos', 'Juan', 'Mateo', 'Santiago', 'Andrés', 'Miguel', 'Sebastián', 'Kevin',
    ],
    last: [
      'Díaz', 'Rodríguez', 'Durán', 'Muñoz', 'Ríos', 'Lerma', 'Sánchez', 'Lucumí',
      'Arias', 'Vargas', 'Castaño', 'Moreno', 'Gómez', 'Martínez', 'López', 'Hernández',
    ],
  },
  CHI: {
    first: [
      'Alexis', 'Arturo', 'Ben', 'Darío', 'Marcelino', 'Paulo', 'Guillermo', 'Vicente',
      'Lucas', 'Matías', 'Felipe', 'Ignacio', 'Diego', 'Sebastián', 'Cristóbal', 'Tomás',
    ],
    last: [
      'Sánchez', 'Vidal', 'Osorio', 'Núñez', 'Díaz', 'Maripán', 'Suazo', 'Pulgar',
      'González', 'Muñoz', 'Rojas', 'Pérez', 'Soto', 'Contreras', 'Silva', 'Martínez',
    ],
  },
  ECU: {
    first: [
      'Moisés', 'Piero', 'Pervis', 'Kendry', 'Willian', 'Gonzalo', 'Jeremy', 'Enner',
      'Ángel', 'Alan', 'Félix', 'José', 'Carlos', 'Kevin', 'Jordy', 'Nilson',
    ],
    last: [
      'Caicedo', 'Hincapié', 'Estupiñán', 'Páez', 'Pacho', 'Plata', 'Sarmiento', 'Valencia',
      'Mena', 'Franco', 'Torres', 'Cifuentes', 'Preciado', 'Méndez', 'Gruezo', 'Rodríguez',
    ],
  },
  PAR: {
    first: [
      'Miguel', 'Julio', 'Diego', 'Ramón', 'Omar', 'Gustavo', 'Mathías', 'Andrés',
      'Antonio', 'Derlis', 'Matías', 'Alejandro', 'Fabian', 'Carlos', 'Damián', 'Ángel',
    ],
    last: [
      'Almirón', 'Enciso', 'Gómez', 'Sosa', 'Alderete', 'Villasanti', 'Cubas', 'Sanabria',
      'González', 'Benítez', 'Martínez', 'López', 'Giménez', 'Vera', 'Duarte', 'Ramírez',
    ],
  },
  PER: {
    first: [
      'Renato', 'Luis', 'Gianluca', 'Pedro', 'Piero', 'Oliver', 'Bryan', 'Marcos',
      'Sergio', 'Wilder', 'Jesús', 'Joao', 'Edison', 'Andy', 'Miguel', 'Carlos',
    ],
    last: [
      'Tapia', 'Advíncula', 'Gallese', 'Quispe', 'Reyna', 'López', 'Peña', 'Cartagena',
      'Guerrero', 'Flores', 'Rodríguez', 'Sánchez', 'García', 'Chávez', 'Rojas', 'Vargas',
    ],
  },

  // ==================== CAF (AFRICA NON-LEAGUE GLOBAL) ====================
  MAR: {
    first: [
      'Achraf', 'Brahim', 'Youssef', 'Sofyan', 'Azzedine', 'Bilal', 'Noussair', 'Nayef',
      'Hakim', 'Amine', 'Ilias', 'Eliesse', 'Ismael', 'Oussama', 'Abde', 'Soufiane',
    ],
    last: [
      'Hakimi', 'En-Nesyri', 'Amrabat', 'Ounahi', 'El Khannouss', 'Mazraoui', 'Aguerd', 'Ziyech',
      'Adli', 'Saibari', 'Ben Seghir', 'Rahimi', 'Ezzalzouli', 'El Kaabi', 'Bounou', 'Al-Amrani',
    ],
  },
  NGA: {
    first: [
      'Victor', 'Ademola', 'Alex', 'Wilfred', 'Samuel', 'Calvin', 'Ola', 'Frank',
      'Kelechi', 'Taiwo', 'Raphael', 'Tolu', 'Chuba', 'Bright', 'Fisayo', 'Emmanuel',
    ],
    last: [
      'Osimhen', 'Lookman', 'Iwobi', 'Ndidi', 'Chukwueze', 'Bassey', 'Aina', 'Onyeka',
      'Iheanacho', 'Awoniyi', 'Onyedika', 'Akpom', 'Okafor', 'Balogun', 'Okoye', 'Eze',
    ],
  },
  SEN: {
    first: [
      'Sadio', 'Nicolas', 'Pape', 'Ismaïla', 'Iliman', 'Kalidou', 'Moussa', 'Lamine',
      'Boulaye', 'Habib', 'Idrissa', 'Cheikhou', 'Abdou', 'Formose', 'Pathé', 'Krépin',
    ],
    last: [
      'Mané', 'Jackson', 'Sarr', 'Ndiaye', 'Koulibaly', 'Niakhaté', 'Camara', 'Dia',
      'Diallo', 'Gueye', 'Kouyaté', 'Mendy', 'Diatta', 'Ciss', 'Seck', 'Faye',
    ],
  },
  CIV: {
    first: [
      'Franck', 'Sébastien', 'Simon', 'Oumar', 'Evan', 'Ibrahim', 'Amad', 'Karim',
      'Wilfried', 'Nicolas', 'Odilon', 'Jean', 'Seko', 'Max', 'Christian', 'Hamed',
    ],
    last: [
      'Kessié', 'Haller', 'Adingra', 'Diakité', 'Ndicka', 'Sangaré', 'Diallo', 'Konaté',
      'Singo', 'Pépé', 'Kossounou', 'Fofana', 'Kouamé', 'Traorè', 'Bamba', 'Boga',
    ],
  },
  EGY: {
    first: [
      'Mohamed', 'Omar', 'Mostafa', 'Mahmoud', 'Emam', 'Hamdy', 'Ahmed', 'Tarek',
      'Ibrahim', 'Karim', 'Ziad', 'Youssef', 'Marwan', 'Ramy', 'Hassan', 'Khaled',
    ],
    last: [
      'Salah', 'Marmoush', 'Mohamed', 'Hassan', 'Ashour', 'Fathy', 'El-Shenawy', 'Hegazy',
      'Abdelmonem', 'Elneny', 'Trezeguet', 'Sayed', 'Attia', 'Rabia', 'Gaber', 'Mansour',
    ],
  },
  GHA: {
    first: [
      'Mohammed', 'Thomas', 'Antoine', 'Ernest', 'Tariq', 'Inaki', 'Jordan', 'Abdul',
      'Kamaldeen', 'Ibrahim', 'Gideon', 'Alexander', 'Daniel', 'Salis', 'Kwasi', 'Kofi',
    ],
    last: [
      'Kudus', 'Partey', 'Semenyo', 'Nuamah', 'Lamptey', 'Ayew', 'Fatawu', 'Sulemana',
      'Mensah', 'Djiku', 'Amartey', 'Boateng', 'Appiah', 'Asamoah', 'Osei', 'Owusu',
    ],
  },
  CMR: {
    first: [
      'André', 'Bryan', 'Carlos', 'Vincent', 'Karl', 'Eric', 'Nouhou', 'Jean-Charles',
      'Frank', 'Martin', 'Olivier', 'Georges-Kévin', 'Moumi', 'Faris', 'Enzo', 'Christopher',
    ],
    last: [
      'Onana', 'Mbeumo', 'Baleba', 'Aboubakar', 'Anguissa', 'Toko Ekambi', 'Tolo', 'Castelletto',
      'Hongla', 'Ntcham', 'Nkoudou', 'Ngamaleu', 'Wooh', 'Tchatchoua', 'Eto’o', 'Song',
    ],
  },
  ALG: {
    first: [
      'Riyad', 'Ismaël', 'Rayan', 'Amine', 'Mohamed', 'Farès', 'Hicham', 'Ramy',
      'Youcef', 'Saïd', 'Yacine', 'Nabil', 'Baghdad', 'Aïssa', 'Karim', 'Anis',
    ],
    last: [
      'Mahrez', 'Bennacer', 'Aït-Nouri', 'Gouiri', 'Amoura', 'Chaïbi', 'Boudaoui', 'Bensebaini',
      'Atal', 'Benrahma', 'Brahimi', 'Bentaleb', 'Mandi', 'Touba', 'Zerrouki', 'Zorgane',
    ],
  },
  MLI: {
    first: [
      'Yves', 'Amadou', 'Mohamed', 'El Bilal', 'Kamory', 'Dorgeles', 'Lassine', 'Moussa',
      'Hamari', 'Sikou', 'Boubacar', 'Aliou', 'Ibrahima', 'Cheick', 'Sékou', 'Adama',
    ],
    last: [
      'Bissouma', 'Haidara', 'Camara', 'Touré', 'Doumbia', 'Nene', 'Sinayoko', 'Traoré',
      'Niakaté', 'Dieng', 'Koné', 'Doucouré', 'Koïta', 'Coulibaly', 'Diarra', 'Sissoko',
    ],
  },
  TUN: {
    first: [
      'Ellyes', 'Hannibal', 'Aïssa', 'Montassar', 'Ali', 'Youssef', 'Elias', 'Seifeddine',
      'Mohamed', 'Nader', 'Hamza', 'Dylan', 'Anis', 'Wajdi', 'Saîf', 'Naim',
    ],
    last: [
      'Skhiri', 'Mejbri', 'Laïdouni', 'Talbi', 'Abdi', 'Msakni', 'Achouri', 'Jaziri',
      'Ben Romdhane', 'Ghandri', 'Rafia', 'Ben Slimane', 'Kechrida', 'Sliti', 'Maâloul', 'Khenissi',
    ],
  },
  COD: {
    first: [
      'Yoane', 'Chancel', 'Arthur', 'Charles', 'Samuel', 'Simon', 'Théo', 'Cédric',
      'Gael', 'Silas', 'Meschack', 'Grady', 'Noah', 'Axel', 'Edo', 'Fiston',
    ],
    last: [
      'Wissa', 'Mbemba', 'Masuaku', 'Pickel', 'Moutoussamy', 'Banza', 'Bongonda', 'Bakambu',
      'Kakuta', 'Katompa', 'Elia', 'Diangana', 'Sadiki', 'Tuanzebe', 'Kayembe', 'Mayele',
    ],
  },

  // ==================== CONCACAF & CARIBBEAN ====================
  USA: {
    first: [
      'Christian', 'Weston', 'Tyler', 'Gio', 'Folarin', 'Antonee', 'Yunus', 'Chris',
      'Malik', 'Ricardo', 'Brenden', 'Tanner', 'Josh', 'Johnny', 'Matt', 'Caleb',
    ],
    last: [
      'Pulisic', 'McKennie', 'Adams', 'Reyna', 'Balogun', 'Robinson', 'Musah', 'Richards',
      'Tillman', 'Pepi', 'Aaronson', 'Tessmann', 'Sargent', 'Cardoso', 'Turner', 'Wiley',
    ],
  },
  MEX: {
    first: [
      'Santiago', 'Edson', 'Hirving', 'Raúl', 'Johan', 'César', 'Luis', 'Orbelín',
      'Julián', 'Diego', 'Roberto', 'Alexis', 'Erick', 'Jorge', 'Israel', 'Rodrigo',
    ],
    last: [
      'Giménez', 'Álvarez', 'Lozano', 'Jiménez', 'Vásquez', 'Montes', 'Chávez', 'Pineda',
      'Quiñones', 'Lainez', 'Alvarado', 'Vega', 'Sánchez', 'Reyes', 'Huescas', 'Romo',
    ],
  },
  CAN: {
    first: [
      'Alphonso', 'Jonathan', 'Stephen', 'Alistair', 'Tajon', 'Ismaël', 'Cyle', 'Moïse',
      'Derek', 'Liam', 'Jacob', 'Richie', 'Dayne', 'Ali', 'Mathieu', 'Theo',
    ],
    last: [
      'Davies', 'David', 'Eustáquio', 'Johnston', 'Buchanan', 'Koné', 'Larin', 'Bombito',
      'Cornelius', 'Millar', 'Shaffelburg', 'Laryea', 'St. Clair', 'Ahmed', 'Choinière', 'Bair',
    ],
  },
  JAM: {
    first: [
      'Leon', 'Michail', 'Demarai', 'Ethan', 'Bobby', 'Shamar', 'Dexter', 'Joel',
      'Andre', 'Damion', 'Di’Shon', 'Kasey', 'Kaheim', 'Renaldo', 'Amari’i', 'Ravel',
    ],
    last: [
      'Bailey', 'Antonio', 'Gray', 'Pinnock', 'De Cordova-Reid', 'Nicholson', 'Lembikisa', 'Latibeaudiere',
      'Blake', 'Lowe', 'Bernard', 'Palmer', 'Dixon', 'Cephas', 'Bell', 'Morrison',
    ],
  },
  SUR: {
    first: [
      'Sheraldo', 'Kenneth', 'Ridgeciano', 'Stefano', 'Denzel', 'Warner', 'Myenty', 'Justin',
      'Immanuel', 'Gyrano', 'Virgil', 'Jaden', 'Richonell', 'Gleofilo', 'Shaquille', 'Djavan',
    ],
    last: [
      'Becker', 'Paal', 'Haps', 'Denswil', 'Jubitana', 'Hahn', 'Abena', 'Lonwijk',
      'Pherai', 'Kerk', 'Misidjan', 'Montnor', 'Margaret', 'Vlijter', 'Pinas', 'Anderson',
    ],
  },

  // ==================== AFC NATIONS ====================
  IDN: {
    first: [
      'Arkhan', 'Bagas', 'Daffa', 'Farel', 'Gibran', 'Hafizh', 'Ihsan', 'Jehan',
      'Kadek', 'Luthfi', 'Marselino', 'Nabil', 'Oktavian', 'Pratama', 'Rafi',
      'Rayhan', 'Saddil', 'Sulthan', 'Tegar', 'Witan', 'Yusuf', 'Zaki', 'Zidan',
    ],
    last: [
      'Aditya', 'Alfarizi', 'Ardiansyah', 'Ferdinan', 'Firmansyah', 'Hakim',
      'Hidayat', 'Mahendra', 'Nugraha', 'Pamungkas', 'Prasetyo', 'Putra',
      'Ramadhan', 'Ridho', 'Saputra', 'Setiawan', 'Syahputra', 'Wibowo', 'Wijaya',
    ],
  },
  JPN: {
    first: ['Haruto', 'Sota', 'Yuto', 'Riku', 'Ren', 'Kaito', 'Takumi', 'Daichi', 'Shota', 'Kento', 'Ryota', 'Yuki', 'Kaoru', 'Ao'],
    last: ['Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato', 'Yoshida', 'Sasaki', 'Kubo', 'Mitoma'],
  },
  KOR: {
    first: ['Min-jun', 'Seo-jun', 'Ji-hoon', 'Hyun-woo', 'Do-hyun', 'Jae-sung', 'Seung-ho', 'Jun-ho', 'Tae-yang', 'Kang-in', 'Min-jae', 'Heung-min'],
    last: ['Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon', 'Jang', 'Lim', 'Han', 'Shin', 'Son', 'Hwang'],
    surnameFirst: true,
  },
  CHN: {
    first: ['Wei', 'Jie', 'Hao', 'Lei', 'Ming', 'Bo', 'Yang', 'Peng', 'Jian', 'Xin', 'Yu', 'Zhen'],
    last: ['Wang', 'Li', 'Zhang', 'Liu', 'Chen', 'Yang', 'Huang', 'Zhao', 'Wu', 'Zhou', 'Xu', 'Sun'],
  },
  AUS: {
    first: ['Lachlan', 'Jack', 'Noah', 'Liam', 'Oliver', 'Callum', 'Harry', 'Ben', 'Riley', 'Connor', 'Toby', 'Mason', 'Nestory', 'Jordan'],
    last: ['Ryan', 'Smith', 'Williams', 'Brown', 'Taylor', 'Wilson', 'Miller', 'Martin', 'O’Connor', 'Kelly', 'Clarke', 'Maclaren', 'Irvine', 'McGree'],
  },
  THA: {
    first: ['Supachai', 'Chanathip', 'Teerasil', 'Sarach', 'Peeradon', 'Kritsada', 'Ekanit', 'Suphanat', 'Thanawat', 'Jakkaphan'],
    last: ['Jaided', 'Songkrasin', 'Dangda', 'Yooyen', 'Chamratsamee', 'Kaman', 'Panya', 'Mueanta', 'Suengchitthawon', 'Praisuwan'],
  },
  MAS: {
    first: ['Arif', 'Safawi', 'Akhyar', 'Faisal', 'Syafiq', 'Haziq', 'Afiq', 'Nazmi', 'Khuzaimi', 'Azam'],
    last: ['Aiman', 'Rasid', 'Rashid', 'Halim', 'Ahmad', 'Aziz', 'Ibrahim', 'Ismail', 'Hassan', 'Zainal'],
  },
  VIE: {
    first: ['Quang', 'Tien', 'Hoang', 'Van', 'Tuan', 'Dinh', 'Xuan', 'Cong', 'Hung', 'Minh'],
    last: ['Nguyen', 'Tran', 'Le', 'Pham', 'Hoang', 'Phan', 'Vu', 'Dang', 'Bui', 'Do'],
  },
  SAU: {
    first: ['Salem', 'Firas', 'Hassan', 'Ali', 'Omar', 'Khalid', 'Tariq', 'Yasser', 'Faisal', 'Nasser', 'Majed', 'Sultan'],
    last: ['Al-Dawsari', 'Al-Buraikan', 'Al-Harbi', 'Al-Shahrani', 'Al-Muwallad', 'Al-Qahtani', 'Al-Malki', 'Al-Ghamdi', 'Al-Tambakti', 'Al-Juwayr'],
  },
  IRN: {
    first: ['Mehdi', 'Sardar', 'Alireza', 'Saeid', 'Omid', 'Amir', 'Hossein', 'Mohammad', 'Milad', 'Reza'],
    last: ['Taremi', 'Azmoun', 'Jahanbakhsh', 'Ezatolahi', 'Hosseini', 'Ghoddos', 'Mohammadi', 'Kanaani', 'Gholizadeh', 'Noorafkan'],
  },
  UZB: {
    first: ['Eldor', 'Abbosbek', 'Jaloliddin', 'Oston', 'Rustam', 'Abdukodir', 'Aziz', 'Timur', 'Sherzod', 'Umid'],
    last: ['Shomurodov', 'Fayzullaev', 'Masharipov', 'Urunov', 'Ashurmatov', 'Khusanov', 'Ganiev', 'Karimov', 'Rahimov', 'Tursunov'],
  },
};

/**
 * Zone-level fallbacks covering ALL 5 UEFA zones and ALL 5 AFC zones.
 */
export const REGIONAL_ZONE_NAME_POOLS: Record<string, NamePool> = {
  UEFA_WEST: {
    first: [
      'Oliver', 'Jack', 'Harry', 'Callum', 'Lucas', 'Théo', 'Daan', 'Bram',
      'Liam', 'Noah', 'Hugo', 'Lewis', 'Kieran', 'Maxime', 'Sander', 'Arthur',
    ],
    last: [
      'Smith', 'Taylor', 'Davies', 'Clarke', 'Moreau', 'Laurent', 'de Jong', 'Bakker',
      'Collins', 'Robertson', 'Peeters', 'Jansen', 'Bennett', 'Mercier', 'Visser', 'Walker',
    ],
  },
  UEFA_SOUTH: {
    first: [
      'Marco', 'Lorenzo', 'Álvaro', 'Diego', 'João', 'Diogo', 'Luka', 'Nikola',
      'Matteo', 'Carlos', 'Tiago', 'Kostas', 'Arda', 'Dušan', 'Pablo', 'Federico',
    ],
    last: [
      'Rossi', 'Conti', 'García', 'Navarro', 'Silva', 'Ferreira', 'Modrić', 'Petrović',
      'Esposito', 'Martínez', 'Oliveira', 'Kovačević', 'Yılmaz', 'Papadopoulos', 'Morales', 'Moretti',
    ],
  },
  UEFA_CENTRAL: {
    first: [
      'Lukas', 'Florian', 'Tobias', 'Maximilian', 'Jakub', 'Tomáš', 'Dominik', 'Piotr',
      'Niklas', 'Felix', 'Mateusz', 'Patrik', 'Jonas', 'Marcel', 'Jan', 'David',
    ],
    last: [
      'Weber', 'Schneider', 'Fischer', 'Bauer', 'Gruber', 'Keller', 'Nowak', 'Kowalski',
      'Novák', 'Svoboda', 'Nagy', 'Kovács', 'Hoffmann', 'Richter', 'Zieliński', 'Steiner',
    ],
  },
  UEFA_NORTH: {
    first: [
      'Viktor', 'Alexander', 'Erling', 'Martin', 'Rasmus', 'Kasper', 'Emil', 'Oscar',
      'Lucas', 'Mikkel', 'Sander', 'Jonas', 'Oliver', 'Magnus', 'Teemu', 'Filip',
    ],
    last: [
      'Andersson', 'Johansson', 'Hansen', 'Olsen', 'Nielsen', 'Jensen', 'Lindberg', 'Solberg',
      'Pedersen', 'Larsen', 'Eriksson', 'Berg', 'Madsen', 'Korhonen', 'Virtanen', 'Rasmussen',
    ],
  },
  UEFA_EAST: {
    first: [
      'Oleksandr', 'Artem', 'Aleksandr', 'Dmitri', 'Radu', 'Andrei', 'Ivan', 'Maksim',
      'Viktor', 'Roman', 'Nikita', 'Denis', 'Bogdan', 'Vlad', 'Sergei', 'Taras',
    ],
    last: [
      'Shevchenko', 'Kovalenko', 'Bondarenko', 'Smirnov', 'Volkov', 'Popescu', 'Radu', 'Morozov',
      'Petrov', 'Ionescu', 'Melnyk', 'Kravchenko', 'Sokolov', 'Novikov', 'Stoica', 'Marchenko',
    ],
  },
  AFF: {
    first: [
      'Arkhan', 'Bagas', 'Daffa', 'Farel', 'Gibran', 'Hafizh', 'Ihsan', 'Kadek', 'Marselino',
      'Nabil', 'Pratama', 'Rafi', 'Rayhan', 'Saddil', 'Witan', 'Zaki', 'Supachai', 'Chanathip',
      'Arif', 'Safawi', 'Quang', 'Hoang', 'Ikhsan', 'Ilhan', 'Lachlan', 'Riley',
    ],
    last: [
      'Aditya', 'Alfarizi', 'Ardiansyah', 'Ferdinan', 'Hakim', 'Hidayat', 'Mahendra', 'Nugraha',
      'Prasetyo', 'Putra', 'Ramadhan', 'Ridho', 'Saputra', 'Setiawan', 'Wijaya', 'Jaided',
      'Aiman', 'Hai', 'Fandi', 'McGree', 'Boyle', 'Irvine',
    ],
  },
  EAFF: {
    first: [
      'Haruto', 'Ren', 'Yuto', 'Sota', 'Kaito', 'Riku', 'Takumi', 'Kaoru', 'Daichi',
      'Min-jae', 'Kang-in', 'Jae-sung', 'Hyun-jun', 'Seung-ho', 'Wei', 'Jun', 'Yuning', 'Hao',
    ],
    last: [
      'Tanaka', 'Sato', 'Suzuki', 'Takahashi', 'Watanabe', 'Nakamura', 'Kobayashi', 'Kubo',
      'Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Son', 'Zhang', 'Wang', 'Li', 'Chen', 'Wu',
    ],
  },
  WAFF: {
    first: [
      'Salem', 'Firas', 'Abdullah', 'Mohammed', 'Sultan', 'Nasser', 'Hassan', 'Ali', 'Yasser',
      'Khalid', 'Tariq', 'Omar', 'Faisal', 'Zaid', 'Akram', 'Almoez', 'Aymen', 'Musa',
    ],
    last: [
      'Al-Dawsari', 'Al-Buraikan', 'Al-Shahrani', 'Al-Harbi', 'Al-Malki', 'Al-Ghamdi',
      'Al-Mansoori', 'Al-Hashimi', 'Afif', 'Al-Haydos', 'Al-Tamari', 'Al-Naimat', 'Hussein',
    ],
  },
  CAFA: {
    first: [
      'Mehdi', 'Sardar', 'Alireza', 'Saeid', 'Omid', 'Eldor', 'Abbosbek', 'Jaloliddin',
      'Oston', 'Rustam', 'Manuchekhr', 'Alisher', 'Gulzhigit', 'Beknaz',
    ],
    last: [
      'Taremi', 'Azmoun', 'Jahanbakhsh', 'Ezatolahi', 'Hosseini', 'Shomurodov',
      'Fayzullaev', 'Masharipov', 'Urunov', 'Ashurmatov', 'Dzhalilov', 'Alykulov',
    ],
  },
  SAFF: {
    first: [
      'Sunil', 'Lallianzuala', 'Anirudh', 'Sahal', 'Manvir', 'Apuia', 'Vikram', 'Nikhil',
      'Jamal', 'Rakib', 'Shekh', 'Ali', 'Anjan', 'Bimal', 'Otis',
    ],
    last: [
      'Chhetri', 'Chhangte', 'Thapa', 'Samad', 'Singh', 'Ralte', 'Partap', 'Poojary',
      'Bhuyan', 'Hossain', 'Morsalin', 'Ashfaq', 'Bista', 'Magar', 'Khan',
    ],
  },
  GLOBAL_DEFAULT: {
    first: [
      'Lucas', 'Mateo', 'Daniel', 'Alex', 'David', 'Samuel', 'Noah', 'Gabriel',
      'Adam', 'Leo', 'Martin', 'Victor', 'Adrian', 'Julian', 'Thomas', 'Benjamin',
    ],
    last: [
      'Silva', 'Martin', 'Santos', 'Miller', 'Costa', 'Weber', 'Keller', 'Moreno',
      'Novak', 'Hansen', 'Rossi', 'Laurent', 'Clark', 'Vargas', 'Mendes', 'Berg',
    ],
  },
};

/**
 * Historical diaspora & neighboring nationalities for academy/club youth intake (~10-15% chance).
 * Keeps clubs predominantly domestic (~85-90%) while reflecting real-world football demographics.
 */
export interface WeightedNation {
  fifaCode: string;
  weight: number;
}

export const DIASPORA_BY_COUNTRY: Record<string, WeightedNation[]> = {
  ENG: [
    { fifaCode: 'IRL', weight: 24 },
    { fifaCode: 'SCO', weight: 18 },
    { fifaCode: 'WAL', weight: 15 },
    { fifaCode: 'NIR', weight: 10 },
    { fifaCode: 'NGA', weight: 12 },
    { fifaCode: 'GHA', weight: 8 },
    { fifaCode: 'JAM', weight: 10 },
    { fifaCode: 'FRA', weight: 3 },
  ],
  FRA: [
    { fifaCode: 'MAR', weight: 22 },
    { fifaCode: 'ALG', weight: 22 },
    { fifaCode: 'SEN', weight: 16 },
    { fifaCode: 'CIV', weight: 14 },
    { fifaCode: 'MLI', weight: 12 },
    { fifaCode: 'CMR', weight: 8 },
    { fifaCode: 'COD', weight: 6 },
  ],
  ESP: [
    { fifaCode: 'ARG', weight: 22 },
    { fifaCode: 'BRA', weight: 18 },
    { fifaCode: 'COL', weight: 16 },
    { fifaCode: 'URU', weight: 14 },
    { fifaCode: 'MAR', weight: 16 },
    { fifaCode: 'ECU', weight: 8 },
    { fifaCode: 'POR', weight: 6 },
  ],
  ITA: [
    { fifaCode: 'ARG', weight: 26 },
    { fifaCode: 'BRA', weight: 20 },
    { fifaCode: 'MAR', weight: 14 },
    { fifaCode: 'NGA', weight: 12 },
    { fifaCode: 'CIV', weight: 10 },
    { fifaCode: 'URU', weight: 10 },
    { fifaCode: 'ROU', weight: 8 },
  ],
  GER: [
    { fifaCode: 'TUR', weight: 28 },
    { fifaCode: 'POL', weight: 18 },
    { fifaCode: 'CRO', weight: 14 },
    { fifaCode: 'AUT', weight: 12 },
    { fifaCode: 'SRB', weight: 10 },
    { fifaCode: 'GHA', weight: 10 },
    { fifaCode: 'NGA', weight: 8 },
  ],
  NED: [
    { fifaCode: 'MAR', weight: 28 },
    { fifaCode: 'SUR', weight: 26 },
    { fifaCode: 'IDN', weight: 18 },
    { fifaCode: 'TUR', weight: 14 },
    { fifaCode: 'BEL', weight: 8 },
    { fifaCode: 'GHA', weight: 6 },
  ],
  POR: [
    { fifaCode: 'BRA', weight: 46 },
    { fifaCode: 'SEN', weight: 14 },
    { fifaCode: 'ARG', weight: 12 },
    { fifaCode: 'COL', weight: 10 },
    { fifaCode: 'URU', weight: 10 },
    { fifaCode: 'ESP', weight: 8 },
  ],
  BEL: [
    { fifaCode: 'MAR', weight: 26 },
    { fifaCode: 'COD', weight: 24 },
    { fifaCode: 'FRA', weight: 18 },
    { fifaCode: 'NED', weight: 14 },
    { fifaCode: 'TUR', weight: 10 },
    { fifaCode: 'ALG', weight: 8 },
  ],
  SCO: [
    { fifaCode: 'ENG', weight: 40 },
    { fifaCode: 'IRL', weight: 30 },
    { fifaCode: 'NIR', weight: 20 },
    { fifaCode: 'WAL', weight: 10 },
  ],
  SUI: [
    { fifaCode: 'GER', weight: 20 },
    { fifaCode: 'ITA', weight: 20 },
    { fifaCode: 'FRA', weight: 20 },
    { fifaCode: 'SRB', weight: 18 },
    { fifaCode: 'CRO', weight: 12 },
    { fifaCode: 'TUR', weight: 10 },
  ],
  AUT: [
    { fifaCode: 'GER', weight: 26 },
    { fifaCode: 'CRO', weight: 22 },
    { fifaCode: 'SRB', weight: 22 },
    { fifaCode: 'TUR', weight: 18 },
    { fifaCode: 'HUN', weight: 12 },
  ],
  IDN: [
    { fifaCode: 'NED', weight: 45 },
    { fifaCode: 'MAS', weight: 25 },
    { fifaCode: 'AUS', weight: 20 },
    { fifaCode: 'JPN', weight: 10 },
  ],
  JPN: [
    { fifaCode: 'BRA', weight: 40 },
    { fifaCode: 'KOR', weight: 30 },
    { fifaCode: 'AUS', weight: 20 },
    { fifaCode: 'USA', weight: 10 },
  ],
  AUS: [
    { fifaCode: 'ENG', weight: 26 },
    { fifaCode: 'SCO', weight: 18 },
    { fifaCode: 'IRL', weight: 16 },
    { fifaCode: 'CRO', weight: 16 },
    { fifaCode: 'ITA', weight: 12 },
    { fifaCode: 'GRE', weight: 12 },
  ],
};

/**
 * Top footballing nations whose domestic leagues are not yet in the database
 * (CONMEBOL, CAF, CONCACAF). Used by `maintainAnnualYouthPopulation` to spawn
 * weighted global Free Agents & Wonderkids so Brazilian, Argentine, African, and
 * North American talents remain vibrant across multi-season saves.
 */
export interface NonLeagueGlobalNation {
  fifaCode: string;
  weight: number;
  /** National youth talent rating (1..100) for OVR/POT scaling */
  youthRating: number;
  zone: string;
}

export const NON_LEAGUE_GLOBAL_REGEN_NATIONS: NonLeagueGlobalNation[] = [
  // Tier 1 South America (highest probability & elite youth ratings)
  { fifaCode: 'BRA', weight: 22, youthRating: 95, zone: 'UEFA_SOUTH' },
  { fifaCode: 'ARG', weight: 18, youthRating: 94, zone: 'UEFA_SOUTH' },
  { fifaCode: 'URU', weight: 7, youthRating: 85, zone: 'UEFA_SOUTH' },
  { fifaCode: 'COL', weight: 8, youthRating: 82, zone: 'UEFA_SOUTH' },
  { fifaCode: 'ECU', weight: 5, youthRating: 78, zone: 'UEFA_SOUTH' },
  { fifaCode: 'CHI', weight: 4, youthRating: 75, zone: 'UEFA_SOUTH' },
  { fifaCode: 'PAR', weight: 3, youthRating: 74, zone: 'UEFA_SOUTH' },
  { fifaCode: 'PER', weight: 3, youthRating: 72, zone: 'UEFA_SOUTH' },
  // Africa (CAF)
  { fifaCode: 'MAR', weight: 8, youthRating: 84, zone: 'WAFF' },
  { fifaCode: 'NGA', weight: 8, youthRating: 83, zone: 'GLOBAL_DEFAULT' },
  { fifaCode: 'SEN', weight: 6, youthRating: 82, zone: 'GLOBAL_DEFAULT' },
  { fifaCode: 'CIV', weight: 6, youthRating: 81, zone: 'GLOBAL_DEFAULT' },
  { fifaCode: 'EGY', weight: 5, youthRating: 78, zone: 'WAFF' },
  { fifaCode: 'GHA', weight: 5, youthRating: 78, zone: 'GLOBAL_DEFAULT' },
  { fifaCode: 'CMR', weight: 4, youthRating: 77, zone: 'GLOBAL_DEFAULT' },
  { fifaCode: 'ALG', weight: 4, youthRating: 78, zone: 'WAFF' },
  { fifaCode: 'MLI', weight: 3, youthRating: 76, zone: 'GLOBAL_DEFAULT' },
  { fifaCode: 'TUN', weight: 2, youthRating: 74, zone: 'WAFF' },
  { fifaCode: 'COD', weight: 2, youthRating: 75, zone: 'GLOBAL_DEFAULT' },
  // North America & Caribbean (CONCACAF)
  { fifaCode: 'USA', weight: 6, youthRating: 80, zone: 'UEFA_WEST' },
  { fifaCode: 'MEX', weight: 6, youthRating: 79, zone: 'UEFA_SOUTH' },
  { fifaCode: 'CAN', weight: 3, youthRating: 76, zone: 'UEFA_WEST' },
  { fifaCode: 'JAM', weight: 2, youthRating: 73, zone: 'UEFA_WEST' },
];

export function pickWeightedItem<T extends { weight: number }>(items: T[]): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let r = Math.random() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}
