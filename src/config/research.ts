// Address of the Apps Script web app that receives the sessions in the Google Sheet of
// the study (see apps-script/LEIA-ME.md). The address is public: the script only stores
// what arrives with the study key, which is typed once on each device and is not in this
// repository. With an empty address nothing is sent, and the sessions leave the device
// only through the exports.
export const UPLOAD_ENDPOINT = 'https://script.google.com/macros/s/AKfycbxRlhlizXDpjPv-R1mndFnQ7D_AYbbPHKAyo-cXWTbLJl0HgIcHTFHVOBBKm1wCFCBl/exec'
