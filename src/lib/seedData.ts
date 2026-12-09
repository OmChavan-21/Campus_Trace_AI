import type { ItemCategory, ItemStatus, ReportType } from "./types";

export interface SeedItemInput {
  id: string;
  report_type: ReportType;
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  occurred_at: string;
  image_url: string;
  reporter_name: string;
  reporter_contact: string;
  private_secret: string;
  status: ItemStatus;
  created_at: string;
}

export const DEMO_SEED_ITEMS: SeedItemInput[] = [
  {
    id: "LOST-101",
    report_type: "lost",
    title: "Black Leather Bifold Wallet",
    category: "Wallet & IDs",
    description:
      "Slim black pebbled leather bifold wallet with light corner wear and dark stitching. Last used near the library print kiosk.",
    location: "Main Library (2nd Floor Reading Room)",
    occurred_at: "2026-12-08T14:20",
    image_url: "/demo-images/lost-black-wallet.png",
    reporter_name: "Maya Lin",
    reporter_contact: "maya.lin@campus.edu",
    private_secret:
      "Faded green mountain sticker inside the clear ID sleeve, blue MetroLink transit card, and library receipt 409.",
    status: "matched",
    created_at: "2026-12-08T14:45:00.000Z",
  },
  {
    id: "FOUND-201",
    report_type: "found",
    title: "Black Bifold Leather Wallet",
    category: "Wallet & IDs",
    description:
      "Found a black pebbled leather bifold wallet on the concrete steps outside the library bike racks. Turned in to the security desk.",
    location: "Main Library Courtyard Entrance",
    occurred_at: "2026-12-08T15:10",
    image_url: "/demo-images/found-black-wallet.png",
    reporter_name: "Library Desk Staff",
    reporter_contact: "library-desk@campus.edu",
    private_secret:
      "Contains a blue MetroLink transit pass, library receipt 409, and a small green mountain decal tucked inside the plastic ID window.",
    status: "matched",
    created_at: "2026-12-08T15:20:00.000Z",
  },
  {
    id: "LOST-102",
    report_type: "lost",
    title: "Apple AirPods Pro (2nd Gen) in Navy Case",
    category: "Electronics",
    description:
      "White AirPods Pro charging case inside a matte navy silicone sleeve with a silver carabiner clip.",
    location: "Student Union Food Court",
    occurred_at: "2026-12-08T12:35",
    image_url: "/demo-images/lost-airpods.png",
    reporter_name: "Jordan Patel",
    reporter_contact: "j.patel@campus.edu",
    private_secret:
      "Laser engraving JP-2026 under the lid and left earbud tip has a small notch.",
    status: "matched",
    created_at: "2026-12-08T13:00:00.000Z",
  },
  {
    id: "FOUND-202",
    report_type: "found",
    title: "AirPods Pro Charging Case (Blue Silicone Cover)",
    category: "Electronics",
    description:
      "Wireless earbuds case inside dark navy silicone protective cover with silver metal clip picked up from booth table 7.",
    location: "Student Union 1st Floor Lounge",
    occurred_at: "2026-12-08T13:15",
    image_url: "/demo-images/found-airpods.png",
    reporter_name: "Samira Khan",
    reporter_contact: "s.khan@campus.edu",
    private_secret:
      "Inside the white lid is laser engraving reading JP-2026.",
    status: "matched",
    created_at: "2026-12-08T13:25:00.000Z",
  },
  {
    id: "LOST-103",
    report_type: "lost",
    title: "Matte Sage Hydro Flask 32oz Bottle",
    category: "Bottles & Accessories",
    description:
      "32oz insulated stainless water bottle, matte sage green, black wide-mouth straw lid, minor dent near the bottom rim.",
    location: "Campus Recreation & Gym",
    occurred_at: "2026-12-07T18:10",
    image_url: "/demo-images/lost-bottle.png",
    reporter_name: "Devon Brooks",
    reporter_contact: "d.brooks@campus.edu",
    private_secret:
      "Two stickers on the back: yellow hexagonal Python logo and an Astronomy Club decal.",
    status: "matched",
    created_at: "2026-12-07T18:40:00.000Z",
  },
  {
    id: "FOUND-203",
    report_type: "found",
    title: "Green Insulated Water Bottle (32oz)",
    category: "Bottles & Accessories",
    description:
      "Sage green stainless metal bottle with black straw cap and small dent on base left near the basketball court bleachers.",
    location: "Campus Recreation & Gym",
    occurred_at: "2026-12-07T19:05",
    image_url: "/demo-images/found-bottle.png",
    reporter_name: "Rec Center Staff",
    reporter_contact: "rec-desk@campus.edu",
    private_secret:
      "Has a yellow Python hexagon sticker and circular Astronomy Club sticker on the side.",
    status: "matched",
    created_at: "2026-12-07T19:20:00.000Z",
  },
  {
    id: "LOST-104",
    report_type: "lost",
    title: "TI-84 Plus CE Graphing Calculator",
    category: "Books & Academics",
    description:
      "Black Texas Instruments TI-84 Plus CE calculator with protective slide cover, left on row 4 desk after calculus quiz.",
    location: "Science Quad Lecture Hall B",
    occurred_at: "2026-12-08T10:45",
    image_url: "/demo-images/lost-calculator.png",
    reporter_name: "Elena Rostova",
    reporter_contact: "e.rostova@campus.edu",
    private_secret:
      "White Dymo label on back reading ER-MATH204 and a blue rubber band around the cover.",
    status: "matched",
    created_at: "2026-12-08T11:10:00.000Z",
  },
  {
    id: "FOUND-204",
    report_type: "found",
    title: "Graphing Calculator (TI-84 Plus CE)",
    category: "Books & Academics",
    description:
      "Found black TI-84 Plus CE graphing calculator with slide case on stone bench outside Science Quad.",
    location: "Science Quad Courtyard",
    occurred_at: "2026-12-08T11:30",
    image_url: "/demo-images/found-calculator.png",
    reporter_name: "Prof. Marcus Vance",
    reporter_contact: "m.vance@campus.edu",
    private_secret:
      "Label sticker on back reads ER-MATH204 with a blue elastic band.",
    status: "matched",
    created_at: "2026-12-08T11:45:00.000Z",
  },
  {
    id: "LOST-105",
    report_type: "lost",
    title: 'Silver MacBook Air 13" in Charcoal Sleeve',
    category: "Electronics",
    description:
      "13-inch silver MacBook Air inside a felt charcoal zippered sleeve with a silver USB-C hub in the front pocket.",
    location: "Engineering Hall Lab 204",
    occurred_at: "2026-12-06T16:00",
    image_url: "/demo-images/lost-laptop.png",
    reporter_name: "Liam O'Connor",
    reporter_contact: "l.oconnor@campus.edu",
    private_secret:
      "Lock screen wallpaper is a golden retriever on a beach and login username is liam_dev.",
    status: "recovered",
    created_at: "2026-12-06T16:30:00.000Z",
  },
  {
    id: "FOUND-205",
    report_type: "found",
    title: "Silver MacBook Air in Grey Felt Sleeve",
    category: "Electronics",
    description:
      "13-inch silver Apple laptop inside charcoal felt zip sleeve with USB-C adapter turned in after evening lab.",
    location: "Engineering Hall Lab 204",
    occurred_at: "2026-12-06T17:15",
    image_url: "/demo-images/found-laptop.png",
    reporter_name: "Eng Lab TA",
    reporter_contact: "lab-ta@campus.edu",
    private_secret:
      "Lock screen shows a golden retriever photo; account handle liam_dev.",
    status: "recovered",
    created_at: "2026-12-06T17:25:00.000Z",
  },
  {
    id: "LOST-106",
    report_type: "lost",
    title: "Brass Dorm Keychain with Green Lanyard",
    category: "Keys & Access",
    description:
      "Two brass room keys and a silver mailbox key attached to a woven forest-green campus lanyard.",
    location: "North Residence Halls Lobby",
    occurred_at: "2026-12-08T08:50",
    image_url: "/demo-images/lost-keys.png",
    reporter_name: "Noah Takahashi",
    reporter_contact: "n.takahashi@campus.edu",
    private_secret:
      "Tag on keyring has handwritten room number N-314 and a tiny brass compass charm.",
    status: "open",
    created_at: "2026-12-08T09:15:00.000Z",
  },
  {
    id: "FOUND-206",
    report_type: "found",
    title: "Tortoiseshell Reading Glasses in Hard Case",
    category: "Eyewear & Apparel",
    description:
      "Amber tortoiseshell frame prescription glasses inside a matte black clamshell hard case left on auditorium seat C12.",
    location: "Arts & Humanities Commons",
    occurred_at: "2026-12-08T16:10",
    image_url: "/demo-images/found-glasses.png",
    reporter_name: "Arts Desk Attendant",
    reporter_contact: "arts-desk@campus.edu",
    private_secret:
      "Microfiber cleaning cloth inside has an optical shop logo from Oakridge Optometry.",
    status: "open",
    created_at: "2026-12-08T16:20:00.000Z",
  },
];
