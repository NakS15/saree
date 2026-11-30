/**
 * APIFeatures — chainable helper for filtering, sorting, and pagination.
 * Usage: new APIFeatures(Model.find(), req.query).filter().sort().paginate()
 */
// Only these fields may be filtered from the query string; anything else (e.g. status) is dropped.
const FILTERABLE = new Set([
  'category', 'vendor', 'price', 'rating', 'colors', 'tags', 'isFeatured', 'isTrending',
  'attributes.fabric', 'attributes.occasion', 'attributes.workType', 'attributes.blousePieceIncluded',
]);

class APIFeatures {
  constructor(query, queryStr) {
    this.query      = query;
    this.queryStr   = queryStr;
    this.filterQuery = {};
  }

  filter() {
    const excludedFields = ['page', 'sort', 'limit', 'fields', 'q'];
    const queryObj = { ...this.queryStr };
    excludedFields.forEach((f) => delete queryObj[f]);

    // Full-text search
    if (this.queryStr.q) {
      this.query = this.query.find({ $text: { $search: this.queryStr.q } });
    }

    // Price range
    if (queryObj.minPrice || queryObj.maxPrice) {
      queryObj.price = {};
      if (queryObj.minPrice) { queryObj.price.$gte = +queryObj.minPrice; delete queryObj.minPrice; }
      if (queryObj.maxPrice) { queryObj.price.$lte = +queryObj.maxPrice; delete queryObj.maxPrice; }
    }

    // Rating filter
    if (queryObj.rating) {
      queryObj.rating = { $gte: +queryObj.rating };
    }

    // Array filters (fabric, occasion, colors)
    ['fabric', 'occasion', 'colors'].forEach((key) => {
      if (queryObj[key]) {
        const vals = Array.isArray(queryObj[key]) ? queryObj[key] : [queryObj[key]];
        if (key === 'fabric') queryObj['attributes.fabric'] = { $in: vals };
        else if (key === 'occasion') queryObj['attributes.occasion'] = { $in: vals };
        else if (key === 'colors') queryObj.colors = { $in: vals };
        delete queryObj[key];
      }
    });

    // Work type
    if (queryObj.workType) {
      queryObj['attributes.workType'] = queryObj.workType;
      delete queryObj.workType;
    }

    // Blouse included
    if (queryObj.blouseIncluded === 'true') {
      queryObj['attributes.blousePieceIncluded'] = true;
      delete queryObj.blouseIncluded;
    }

    // Boolean flags (isFeatured, isTrending)
    ['isFeatured', 'isTrending'].forEach((flag) => {
      if (queryObj[flag]) {
        queryObj[flag] = queryObj[flag] === 'true';
      }
    });

    Object.keys(queryObj).forEach((k) => { if (!FILTERABLE.has(k)) delete queryObj[k]; });

    // MongoDB operators ($gt, $gte, etc.)
    // Only bare operator keys from the query string (price[gte]=1) get a $; ones set above already have it
    let str = JSON.stringify(queryObj);
    str = str.replace(/"(gt|gte|lt|lte|in|nin)":/g, (m, op) => `"$${op}":`);
    const parsed = JSON.parse(str);

    // Included so the result count for a search matches what is listed
    this.filterQuery = this.queryStr.q ? { ...parsed, $text: { $search: String(this.queryStr.q) } } : parsed;
    this.query = this.query.find(parsed);
    return this;
  }

  sort() {
    if (this.queryStr.sort) {
      const sortBy = this.queryStr.sort.split(',').join(' ');
      this.query = this.query.sort(sortBy);
    } else {
      this.query = this.query.sort('-createdAt');
    }
    return this;
  }

  paginate() {
    const page  = Math.max(parseInt(this.queryStr.page)  || 1, 1);
    const limit = Math.min(parseInt(this.queryStr.limit) || 12, 100);
    const skip  = (page - 1) * limit;
    this.query  = this.query.skip(skip).limit(limit);
    return this;
  }
}

module.exports = APIFeatures;
