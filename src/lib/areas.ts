import type { LatLng } from "./domain";

export const DEFAULT_CENTER: LatLng = { lat: 17.4239, lng: 78.4738 };

export const AREAS: { name: string; position: LatLng }[] = [
  { name: "Ameerpet", position: { lat: 17.4375, lng: 78.4483 } },
  { name: "Banjara Hills", position: { lat: 17.4126, lng: 78.439 } },
  { name: "Begumpet", position: { lat: 17.4447, lng: 78.4664 } },
  { name: "Dilsukhnagar", position: { lat: 17.3688, lng: 78.5247 } },
  { name: "Gachibowli", position: { lat: 17.4401, lng: 78.3489 } },
  { name: "Himayatnagar", position: { lat: 17.401, lng: 78.4855 } },
  { name: "Kondapur", position: { lat: 17.4622, lng: 78.3568 } },
  { name: "Kukatpally", position: { lat: 17.4948, lng: 78.3996 } },
  { name: "Madhapur", position: { lat: 17.4483, lng: 78.3915 } },
  { name: "Mehdipatnam", position: { lat: 17.3959, lng: 78.4312 } },
  { name: "Secunderabad", position: { lat: 17.4399, lng: 78.4983 } },
  { name: "Uppal", position: { lat: 17.4058, lng: 78.5591 } },
];
