import type { HotelOffer, SupplierName } from '@hotel-rate-comparator/shared';

type CityHotelCatalog = Record<string, { supplierA: HotelOffer[]; supplierB: HotelOffer[] }>;

const CATALOG: CityHotelCatalog = {
  delhi: {
    supplierA: [
      {
        hotelId: 'HOTEL_101',
        name: 'Hotel Sunrise',
        price: 4500,
        currency: 'INR',
        city: 'Delhi',
      },
      {
        hotelId: 'HOTEL_102',
        name: 'Connaught Grand Inn',
        price: 5200,
        currency: 'INR',
        city: 'Delhi',
      },
      {
        hotelId: 'HOTEL_103',
        name: 'Imperial Heritage Suites',
        price: 6800,
        currency: 'INR',
        city: 'Delhi',
      },
    ],
    supplierB: [
      {
        hotelId: 'HOTEL_101',
        name: 'Hotel Sunrise',
        price: 4200,
        currency: 'INR',
        city: 'Delhi',
      },
      {
        hotelId: 'HOTEL_204',
        name: 'Aerocity Courtyard',
        price: 4950,
        currency: 'INR',
        city: 'Delhi',
      },
      {
        hotelId: 'HOTEL_205',
        name: 'Lotus Regency',
        price: 6100,
        currency: 'INR',
        city: 'Delhi',
      },
    ],
  },
  mumbai: {
    supplierA: [
      {
        hotelId: 'HOTEL_301',
        name: 'Marine Bay Residency',
        price: 5100,
        currency: 'INR',
        city: 'Mumbai',
      },
      {
        hotelId: 'HOTEL_302',
        name: 'Bandra Boutique Stay',
        price: 6300,
        currency: 'INR',
        city: 'Mumbai',
      },
    ],
    supplierB: [
      {
        hotelId: 'HOTEL_301',
        name: 'Marine Bay Residency',
        price: 5450,
        currency: 'INR',
        city: 'Mumbai',
      },
      {
        hotelId: 'HOTEL_303',
        name: 'Colaba Harbor View',
        price: 5900,
        currency: 'INR',
        city: 'Mumbai',
      },
    ],
  },
  bengaluru: {
    supplierA: [
      {
        hotelId: 'HOTEL_401',
        name: 'Garden City Suites',
        price: 3800,
        currency: 'INR',
        city: 'Bengaluru',
      },
      {
        hotelId: 'HOTEL_402',
        name: 'Indiranagar Urban Loft',
        price: 4600,
        currency: 'INR',
        city: 'Bengaluru',
      },
    ],
    supplierB: [
      {
        hotelId: 'HOTEL_401',
        name: 'Garden City Suites',
        price: 3800,
        currency: 'INR',
        city: 'Bengaluru',
      },
      {
        hotelId: 'HOTEL_403',
        name: 'MG Road Pavilion',
        price: 4400,
        currency: 'INR',
        city: 'Bengaluru',
      },
    ],
  },
  goa: {
    supplierA: [
      {
        hotelId: 'HOTEL_501',
        name: 'Palm Breeze Resort',
        price: 5600,
        currency: 'INR',
        city: 'Goa',
      },
      {
        hotelId: 'HOTEL_502',
        name: 'Calangute Sands Villa',
        price: 6400,
        currency: 'INR',
        city: 'Goa',
      },
    ],
    supplierB: [
      {
        hotelId: 'HOTEL_501',
        name: 'Palm Breeze Resort',
        price: 4900,
        currency: 'INR',
        city: 'Goa',
      },
      {
        hotelId: 'HOTEL_503',
        name: 'Anjuna Cliffside Inn',
        price: 5300,
        currency: 'INR',
        city: 'Goa',
      },
    ],
  },
  jaipur: {
    supplierA: [
      {
        hotelId: 'HOTEL_601',
        name: 'Hawa Mahal Courtyard',
        price: 3200,
        currency: 'INR',
        city: 'Jaipur',
      },
      {
        hotelId: 'HOTEL_602',
        name: 'Amber Fort Retreat',
        price: 4300,
        currency: 'INR',
        city: 'Jaipur',
      },
    ],
    supplierB: [
      {
        hotelId: 'HOTEL_601',
        name: 'Hawa Mahal Courtyard',
        price: 3550,
        currency: 'INR',
        city: 'Jaipur',
      },
      {
        hotelId: 'HOTEL_603',
        name: 'Pink City Haveli',
        price: 3900,
        currency: 'INR',
        city: 'Jaipur',
      },
    ],
  },
};

function formatCityDisplayName(city: string): string {
  return city
    .trim()
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function getMockHotelsForSupplier(supplier: SupplierName, rawCity: string): HotelOffer[] {
  const normalized = rawCity.trim().toLowerCase();
  const entry = CATALOG[normalized];

  if (entry) {
    const list = supplier === 'Supplier A' ? entry.supplierA : entry.supplierB;
    return list.map((hotel) => ({ ...hotel }));
  }

  const displayCity = formatCityDisplayName(rawCity);
  if (supplier === 'Supplier A') {
    return [
      {
        hotelId: 'HOTEL_901',
        name: `${displayCity} Central Grand`,
        price: 4600,
        currency: 'INR',
        city: displayCity,
      },
      {
        hotelId: 'HOTEL_902',
        name: `${displayCity} Executive Plaza`,
        price: 5400,
        currency: 'INR',
        city: displayCity,
      },
    ];
  }

  return [
    {
      hotelId: 'HOTEL_901',
      name: `${displayCity} Central Grand`,
      price: 4350,
      currency: 'INR',
      city: displayCity,
    },
    {
      hotelId: 'HOTEL_903',
      name: `${displayCity} Parkside Inn`,
      price: 5100,
      currency: 'INR',
      city: displayCity,
    },
  ];
}

