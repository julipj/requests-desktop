// The Postman SDK still calls Faker 5 names. Expose the corresponding generators only.
const { faker: f } = require("@faker-js/faker/locale/en");
const image = { ...f.image, imageUrl: () => f.image.url() };
for (const category of "abstract animals business cats city food nightlife fashion people nature sports transport".split(
  " ",
)) {
  image[category] = () =>
    "https://loremflickr.com/640/480/" +
    category +
    "?lock=" +
    f.number.int(99999);
}
module.exports = {
  ...f,
  phone: {
    phoneNumber: f.phone.number,
    phoneNumberFormat: () =>
      [3, 3, 4].map((n) => f.string.numeric(n)).join("-"),
  },
  datatype: {
    ...f.datatype,
    number: (n) => f.number.int(n),
    uuid: f.string.uuid,
  },
  random: {
    word: f.word.sample,
    arrayElement: f.helpers.arrayElement,
    alphaNumeric: () => f.string.alphanumeric(1),
  },
  address: { ...f.location, streetName: f.location.street },
  commerce: { ...f.commerce, color: f.color.human },
  company: {
    ...f.company,
    companyName: f.company.name,
    companySuffix: () => f.helpers.arrayElement(["Inc", "LLC", "Ltd", "Group"]),
    bs: f.company.buzzPhrase,
    bsAdjective: f.company.buzzAdjective,
    bsBuzz: f.company.buzzVerb,
    bsNoun: f.company.buzzNoun,
  },
  finance: {
    ...f.finance,
    account: f.finance.accountNumber,
    mask: () => "****" + f.string.numeric(4),
  },
  image,
  name: { ...f.person, findName: f.person.fullName },
  internet: {
    ...f.internet,
    userName: f.internet.username,
    color: () => f.color.rgb(),
  },
};
