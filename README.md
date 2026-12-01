# Shades 360 website

This is a multi-page salon website with a small Node.js CMS for home-page offers. The CMS stores content on the server so published offers appear for every visitor, rather than only in the admin's browser.

```powershell
npm start
```

Open [http://localhost:4174](http://localhost:4174) for the public website and [http://localhost:4174/admin](http://localhost:4174/admin) to manage offers.

On the first launch, the terminal prints a one-time setup code. Enter it at `/admin`, create an admin email and a strong password of at least 12 characters, then sign in. The code stays valid across server restarts until the admin account is created. After setup, the code is removed.

In the admin panel, create, edit, publish, schedule, or delete promotions. Published offers appear on the Home page only during their start and end dates. Each offer can include an image, description, call-to-action label, and link. Leave the image blank to use the site's gold artwork treatment.

Offer content and the hashed admin credential are stored in `data/`, outside the public website files. That directory is ignored by Git. Keep it persistent and backed up when hosting the site. Static-only hosting will serve the pages but cannot run the admin API or save offers; the Node server and its persistent storage must be deployed together. The original utility assets remain in `utils/`; optimized website imagery lives in `images/`.
