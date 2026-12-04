import { NextResponse } from "next/server";

/** Sample spreadsheet (CSV) with the column names we read. */
export function GET() {
  const csv = "Name,Mobile,Email,Role,Joining date\nRohan Mehta,+91 98200 31457,rohan@example.com,Store Manager,05/01/2027\nSneha Kulkarni,9820031458,,Cashier,05/01/2027\n";
  return new NextResponse(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="joiners_template.csv"' } });
}
