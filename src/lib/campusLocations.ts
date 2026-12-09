export interface CampusZone {
  id: string;
  name: string;
  cluster: string;
  x: number; // relative campus grid meters (approx)
  y: number;
  aliases: string[];
  custodyDesk: string;
}

export const CAMPUS_ZONES: CampusZone[] = [
  {
    id: "main-library",
    name: "Main Library",
    cluster: "Academic Core",
    x: 0,
    y: 0,
    aliases: ["library", "reading room", "study hall", "library courtyard", "library entrance", "reference desk", "print kiosk"],
    custodyDesk: "Main Library Front Security Desk",
  },
  {
    id: "student-union",
    name: "Student Union",
    cluster: "Central Campus",
    x: 160,
    y: 40,
    aliases: ["union", "student center", "food court", "cafeteria", "lounge", "bookstore", "booth"],
    custodyDesk: "Student Union Information & Lost-and-Found Desk",
  },
  {
    id: "science-quad",
    name: "Science Quad",
    cluster: "Academic Core",
    x: -140,
    y: 90,
    aliases: ["science", "chemistry", "biology", "physics", "lab", "lecture hall", "courtyard"],
    custodyDesk: "Science Complex Reception Desk",
  },
  {
    id: "engineering-hall",
    name: "Engineering Hall",
    cluster: "North Academic",
    x: -220,
    y: -110,
    aliases: ["engineering", "cs building", "computer lab", "makerspace", "robotics", "ec building"],
    custodyDesk: "Engineering Hall Room 102 Admin Office",
  },
  {
    id: "north-dorms",
    name: "North Residence Halls",
    cluster: "Residential",
    x: 240,
    y: -190,
    aliases: ["dorm", "residence", "north hall", "oak hall", "maple hall", "hostel"],
    custodyDesk: "North Residential Life Office",
  },
  {
    id: "athletic-center",
    name: "Campus Recreation & Gym",
    cluster: "West Campus",
    x: -320,
    y: 160,
    aliases: ["gym", "recreation", "rec center", "locker", "court", "track", "stadium", "bleachers"],
    custodyDesk: "Recreation Center Member Services Desk",
  },
  {
    id: "transit-plaza",
    name: "Campus Transit Plaza",
    cluster: "South Gate",
    x: 110,
    y: 250,
    aliases: ["bus stop", "shuttle", "transit", "bike rack", "parking", "south gate"],
    custodyDesk: "Campus Safety South Gate Booth",
  },
  {
    id: "arts-commons",
    name: "Arts & Humanities Commons",
    cluster: "East Campus",
    x: 290,
    y: 110,
    aliases: ["arts", "music", "auditorium", "theater", "humanities", "studio"],
    custodyDesk: "Arts Commons Main Lobby Desk",
  },
];

export const CAMPUS_LOCATION_OPTIONS: string[] = [
  "Main Library (2nd Floor Reading Room)",
  "Main Library Courtyard Entrance",
  "Student Union Food Court",
  "Student Union 1st Floor Lounge",
  "Engineering Hall Lab 204",
  "Engineering Hall Makerspace",
  "Science Quad Lecture Hall B",
  "Science Quad Courtyard",
  "Campus Recreation & Gym",
  "North Residence Halls Lobby",
  "Campus Transit Plaza Shuttle Stop",
  "Arts & Humanities Commons",
];

export function resolveCampusZone(locationText: string): CampusZone | null {
  const lower = locationText.toLowerCase();
  let bestZone: CampusZone | null = null;
  let bestHits = 0;

  for (const zone of CAMPUS_ZONES) {
    let hits = 0;
    if (lower.includes(zone.name.toLowerCase())) {
      hits += 4;
    }
    for (const alias of zone.aliases) {
      if (lower.includes(alias)) {
        hits += 1;
      }
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestZone = zone;
    }
  }

  return bestZone;
}

export interface LocationProximityAnalysis {
  score: number; // 0..100
  distanceMeters: number | null;
  estimatedWalkMinutes: number | null;
  sameZone: boolean;
  sameCluster: boolean;
  relationshipLabel:
    | "Exact Location"
    | "Same Building / Zone"
    | "Adjacent Academic Cluster"
    | "Cross-Campus Corridor"
    | "Shared Keywords (Unmapped)"
    | "Distinct Unmapped Zones";
  zoneA: CampusZone | null;
  zoneB: CampusZone | null;
  factors: string[];
  explanation: string;
}

export function computeLocationProximity(
  locA: string,
  locB: string
): LocationProximityAnalysis {
  const normA = locA.trim().toLowerCase();
  const normB = locB.trim().toLowerCase();

  const zoneA = resolveCampusZone(locA);
  const zoneB = resolveCampusZone(locB);

  if (normA === normB) {
    return {
      score: 100,
      distanceMeters: 0,
      estimatedWalkMinutes: 0,
      sameZone: true,
      sameCluster: true,
      relationshipLabel: "Exact Location",
      zoneA,
      zoneB,
      factors: [
        `Exact string match on reported location ("${locA}").`,
        "0m separation — highest possible spatial certainty.",
      ],
      explanation: `Exact same reported location (${locA}).`,
    };
  }

  if (zoneA && zoneB) {
    const dx = zoneA.x - zoneB.x;
    const dy = zoneA.y - zoneB.y;
    const dist = Math.round(Math.hypot(dx, dy));
    const walkMins = Math.max(1, Math.round(dist / 75));

    if (zoneA.id === zoneB.id) {
      return {
        score: 94,
        distanceMeters: 35,
        estimatedWalkMinutes: 1,
        sameZone: true,
        sameCluster: true,
        relationshipLabel: "Same Building / Zone",
        zoneA,
        zoneB,
        factors: [
          `Both "${locA}" and "${locB}" map to the ${zoneA.name} zone (${zoneA.cluster}).`,
          "Typical indoor-to-exit transfer (~35m, <1 min walk), consistent with an item dropped along an exit path.",
        ],
        explanation: `Both locations fall within the ${zoneA.name} zone (~35m apart, <1 min walk).`,
      };
    }

    if (zoneA.cluster === zoneB.cluster) {
      const score = Math.max(68, Math.round(90 - dist * 0.08));
      return {
        score,
        distanceMeters: dist,
        estimatedWalkMinutes: walkMins,
        sameZone: false,
        sameCluster: true,
        relationshipLabel: "Adjacent Academic Cluster",
        zoneA,
        zoneB,
        factors: [
          `${zoneA.name} and ${zoneB.name} both sit inside the ${zoneA.cluster} cluster.`,
          `Campus path separation is ~${dist}m (~${walkMins} min walk).`,
        ],
        explanation: `${zoneA.name} and ${zoneB.name} share the ${zoneA.cluster} (~${dist}m / ~${walkMins} min walk).`,
      };
    }

    const score = Math.max(15, Math.round(100 - dist * 0.16));
    return {
      score,
      distanceMeters: dist,
      estimatedWalkMinutes: walkMins,
      sameZone: false,
      sameCluster: false,
      relationshipLabel: "Cross-Campus Corridor",
      zoneA,
      zoneB,
      factors: [
        `${zoneA.name} (${zoneA.cluster}) and ${zoneB.name} (${zoneB.cluster}) are in different campus clusters.`,
        `Cross-campus separation is ~${dist}m (~${walkMins} min walk), lowering direct-drop likelihood unless carried.`,
      ],
      explanation: `${zoneA.name} (${zoneA.cluster}) and ${zoneB.name} (${zoneB.cluster}) are ~${dist}m apart (~${walkMins} min walk).`,
    };
  }

  const tokensA = new Set(normA.split(/[^a-z0-9]+/).filter((t) => t.length > 2));
  const tokensB = new Set(normB.split(/[^a-z0-9]+/).filter((t) => t.length > 2));
  const overlap = [...tokensA].filter((t) => tokensB.has(t));
  if (overlap.length > 0) {
    return {
      score: 72,
      distanceMeters: null,
      estimatedWalkMinutes: null,
      sameZone: false,
      sameCluster: false,
      relationshipLabel: "Shared Keywords (Unmapped)",
      zoneA,
      zoneB,
      factors: [
        `Custom locations share campus keywords (${overlap.join(", ")}), though one or both are outside named zones.`,
      ],
      explanation: `Shared location keywords detected (${overlap.join(", ")}).`,
    };
  }

  return {
    score: 30,
    distanceMeters: null,
    estimatedWalkMinutes: null,
    sameZone: false,
    sameCluster: false,
    relationshipLabel: "Distinct Unmapped Zones",
    zoneA,
    zoneB,
    factors: [
      `Locations ("${locA}" vs "${locB}") do not resolve to overlapping campus zones or shared landmarks.`,
    ],
    explanation: `Different campus locations ("${locA}" vs "${locB}").`,
  };
}
