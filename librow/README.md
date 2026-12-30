# Lib'Row

Neighborhood book rentals: borrow a book for a week, pay online, pick it up and return it at the pickup spot.

**Live site:** https://tiffany-is-awesome.github.io/My-Own-Projects/librow/

The whole app is one file, `index.html`. Books, rentals, members and settings live in Supabase (tables starting with `librow_`). Book covers are stored in the `librow-covers` bucket. Add books reads the title from each cover photo on the owner's own device (`lib/title-reader.js`, plain text recognition) and looks the book up in Open Library and Apple Books, which are free and need no key; the photo itself never goes there. Categories, ages, illustrator, edition and summary fill in too, the cover type is a guess (the photo is compared with the pictures of each edition; `format_guess` marks it), and a tidy new category can join the list (setting `categories`; `cats_no` remembers the ones the owner removed). There is no chatbot or paid AI, and prices fill in from the owner's price guide (setting `price_rules`). Deleting a book only sets `librow_books.deleted_at`, so its rental history stays.

## For customers
Home, Books, Membership, About & FAQ, Cart and My account. Customers make an account to reserve books, pay online (with a payment screenshot) for books and the membership, keep a wishlist, join waiting lists, extend a rental once, leave reviews, request books and send feedback.

## For the owner
Sign in with the owner account and a **Business** page appears: On loan, Rentals, Members, Inbox, Add books, Bookshelf, Spreadsheet, Sales and Settings.

## One-time Supabase setting
Authentication → URL Configuration → **Redirect URLs**: add
`https://tiffany-is-awesome.github.io/My-Own-Projects/librow/**`
so the "confirm your email" and sign-in links come back to Lib'Row.

## Logo
Put the image in this folder (for example `logo.png`) and set `LOGO_URL = "logo.png"` near the top of the script.

A paid order (screenshot sent or payment confirmed) stays reserved until the owner taps Mark as lent; only unpaid orders expire by themselves. Anyone else who wants a reserved or lent book joins its waiting list, also by itself when two people check out the same book.

- 2026-12-30: patches/home-edit.py, run after payment-page.py, membership-pay.py and shelf-fit.py. The owner edits the home page in place; words hm_* in about_page.
