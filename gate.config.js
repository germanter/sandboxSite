// TURNSTILE AÇ / KAPA: enabled değerini true ya da false yap, commit et.
export default {
  enabled: false,
  sitekey: "0x4AAAAAAGsNZgvvc-qflNPi", // public key
  hosts: ["jajsu.xyz", "www.jajsu.xyz"], // gate only runs on these
  hours: 12, // how long a visitor stays verified
  allowSearchBots: true, // let Google/Bing through (checked by User-Agent only)
};
