package ir.kingsms.connect

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.security.MessageDigest

class QItem(val id: Long, val clientId: String, val sender: String, val body: String, val receivedAt: String, val source: String, val attempts: Int, val sim: Int? = null)

/** صف پایدار محلی: پیامک ابتدا اینجا (رمزنگاری‌شده) ذخیره می‌شود، سپس ارسال می‌شود. */
class Db private constructor(c: Context) : SQLiteOpenHelper(c, "queue.db", null, 2) {
    override fun onCreate(d: SQLiteDatabase) {
        d.execSQL(
            """create table q(id integer primary key autoincrement, client_id text unique, sender text, body_enc text,
               received_at text, source text, status text default 'pending', attempts int default 0, next_try integer default 0,
               server_status text, last_error text, created integer, sim integer)"""
        )
    }
    override fun onUpgrade(d: SQLiteDatabase, o: Int, n: Int) { if (o < 2) d.execSQL("alter table q add column sim integer") }

    private fun sha(s: String) = MessageDigest.getInstance("SHA-256").digest(s.toByteArray()).joinToString("") { "%02x".format(it) }

    @Synchronized
    fun enqueue(sender: String, body: String, receivedAt: String, source: String, sim: Int? = null): Boolean {
        val v = ContentValues().apply {
            put("client_id", sha("$sender|$receivedAt|$body")); put("sender", sender); put("body_enc", Crypto.enc(body))
            put("received_at", receivedAt); put("source", source); put("created", System.currentTimeMillis())
            if (sim != null) put("sim", sim)
        }
        return writableDatabase.insertWithOnConflict("q", null, v, SQLiteDatabase.CONFLICT_IGNORE) != -1L
    }

    @Synchronized
    fun due(limit: Int = 20): List<QItem> {
        val out = ArrayList<QItem>()
        readableDatabase.rawQuery(
            "select id,client_id,sender,body_enc,received_at,source,attempts,sim from q where status='pending' and next_try<=? order by id limit ?",
            arrayOf(System.currentTimeMillis().toString(), limit.toString())
        ).use { c -> while (c.moveToNext()) out += QItem(c.getLong(0), c.getString(1), c.getString(2), Crypto.dec(c.getString(3)), c.getString(4), c.getString(5), c.getInt(6), if (c.isNull(7)) null else c.getInt(7)) }
        return out
    }

    @Synchronized
    fun mark(id: Long, status: String, serverStatus: String? = null, err: String? = null, attempts: Int = 0) {
        val next = if (status == "pending") System.currentTimeMillis() + minOf(5000L shl attempts.coerceAtMost(8), 900_000L) else 0
        writableDatabase.execSQL(
            "update q set status=?,server_status=coalesce(?,server_status),last_error=?,attempts=?,next_try=? where id=?",
            arrayOf(status, serverStatus, err, attempts, next, id)
        )
    }

    @Synchronized
    fun pending(): Int = readableDatabase.rawQuery("select count(*) from q where status='pending'", null).use { it.moveToFirst(); it.getInt(0) }

    @Synchronized
    fun recent(n: Int = 15): List<String> {
        val out = ArrayList<String>()
        readableDatabase.rawQuery("select received_at,sender,source,status,server_status from q order by id desc limit ?", arrayOf(n.toString()))
            .use { c -> while (c.moveToNext()) out += "${Fa.iso(c.getString(0))} · ${c.getString(1)} · ${c.getString(2)} · ${c.getString(3)}/${c.getString(4) ?: "—"}" }
        return out
    }

    @Synchronized
    fun search(sender: String, amount: String, date: String): List<Pair<String, String>> {
        val out = ArrayList<Pair<String, String>>()
        readableDatabase.rawQuery("select received_at,sender,body_enc from q order by id desc", null).use { c ->
            while (c.moveToNext() && out.size < 50) {
                val day = Fa.iso(c.getString(0)).substringBefore(' ')
                if (!c.getString(1).contains(sender, true) || !day.startsWith(date)) continue
                if (amount.isNotEmpty() && !Neon.latin(Crypto.dec(c.getString(2))).replace(",", "").replace("٬", "").contains(amount)) continue
                out += c.getString(1) to day
            }
        }
        return out
    }

    @Synchronized
    fun countSince(ms: Long): Int = readableDatabase.rawQuery("select count(*) from q where created>=?", arrayOf(ms.toString())).use { it.moveToFirst(); it.getInt(0) }

    @Synchronized
    fun lastCreated(): Long? = readableDatabase.rawQuery("select max(created) from q", null).use { if (it.moveToFirst() && !it.isNull(0)) it.getLong(0) else null }

    @Synchronized
    fun cleanup(days: Int = 30) {
        writableDatabase.execSQL("delete from q where status in ('sent','rejected') and created<?", arrayOf(System.currentTimeMillis() - days * 86_400_000L))
    }

    companion object {
        @Volatile private var inst: Db? = null
        fun get(c: Context) = inst ?: synchronized(this) { inst ?: Db(c.applicationContext).also { inst = it } }
    }
}
