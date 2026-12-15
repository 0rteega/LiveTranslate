import { saveNetworkProfile } from "../lib/save-network-profile";

saveNetworkProfile(process.argv[2] ?? "")
  .then(profile => console.log(JSON.stringify(profile)))
  .catch(error => {
    console.error("Could not save the LiveTranslate network profile:", error.message);
    process.exitCode = 1;
  });
